import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { MessageSquare, MessageSquareText, Send, Sparkles, ArrowRight, History, Search, Loader2, Save, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { AIMessageRenderer, type DirectoryStaffer } from "@/components/ai-message-renderer";
import { AddToStrategy } from "@/components/add-to-strategy";
import { strategyContext } from "@/lib/strategy";
import type { ClientPortal } from "@shared/schema";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  provider?: string;
  staffers?: DirectoryStaffer[];
}

// Keep these aligned with what the assistant can actually answer from platform
// data (currently: the LegiStorm staff directory via search_staffer_directory).
const SUGGESTED_PROMPTS = [
  "Who are Mike Johnson's senior staff?",
  "Who is the scheduler in Hakeem Jeffries' office?",
  "Find health policy staffers on the Senate Finance Committee",
  "Who handles defense policy for the House Armed Services Committee?",
  "Who is the legislative director for Chuck Schumer?",
  "Find communications directors in leadership offices",
];

// Only providers the backend reports as actually configured are shown.
const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic Claude",
  openai: "OpenAI",
  gemini: "Google Gemini",
};

const INPUT_MAX_PX = 280;

// Radix lays scroll content out as a table, which grows to fit its longest line
// and gets cut off at the panel's edge. As a block it keeps the panel's width.
const CHAT_SCROLL = "flex-1 [&>[data-radix-scroll-area-viewport]>div]:!block";

/** Grow the box with what's typed, up to INPUT_MAX_PX; then it scrolls. */
function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  const borders = el.offsetHeight - el.clientHeight;
  el.style.height = `${Math.min(el.scrollHeight + borders, INPUT_MAX_PX)}px`;
}

export function openAIChat(prefillMessage?: string) {
  window.dispatchEvent(new CustomEvent("open-ai-chat", { detail: { message: prefillMessage } }));
}

// On large screens the top bar's "Research assistant" item opens this panel
// (openAIChat), so the button here only shows on smaller screens.
export function GlobalAIChat() {
  const { toast } = useToast();
  const [location] = useLocation();
  const onStrategyPage = location === "/strategy";
  const [isOpen, setIsOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("auto");
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [selectedPortalId, setSelectedPortalId] = useState("");
  const [messageToSave, setMessageToSave] = useState<ChatMessage | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    const saved = localStorage.getItem("ai-agent-recent-searches");
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setIsOpen(true);
      if (detail?.message) {
        setChatInput(detail.message);
      }
    };
    window.addEventListener("open-ai-chat", handler);
    return () => window.removeEventListener("open-ai-chat", handler);
  }, []);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  // The panel mounts after it opens, so size a prefilled question then too.
  const setInputRef = useCallback((el: HTMLTextAreaElement | null) => {
    inputRef.current = el;
    fitHeight(el);
  }, []);
  useLayoutEffect(() => fitHeight(inputRef.current), [chatInput]);

  // Bring each new question or answer into view, from its first line.
  const lastMessageRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    lastMessageRef.current?.scrollIntoView({ block: "start" });
  }, [chatMessages.length]);

  const { data: portals = [] } = useQuery<ClientPortal[]>({
    queryKey: ["/api/portals"],
  });

  const { data: providerData } = useQuery<{ providers: string[] }>({
    queryKey: ["/api/ai/providers"],
    staleTime: 5 * 60 * 1000,
  });
  const availableProviders = providerData?.providers ?? [];

  const saveRecentSearch = (query: string) => {
    const updated = [query, ...recentSearches.filter(s => s !== query)].slice(0, 5);
    setRecentSearches(updated);
    localStorage.setItem("ai-agent-recent-searches", JSON.stringify(updated));
  };

  const chatMutation = useMutation({
    mutationFn: async (message: string) => {
      // By now the new question is usually the last message on screen; it goes
      // in `message`, so don't send it a second time in the history.
      const last = chatMessages[chatMessages.length - 1];
      const history = last?.role === "user" && last.content === message ? chatMessages.slice(0, -1) : chatMessages;
      const res = await apiRequest("POST", "/api/research/chat", { 
        message, 
        context: onStrategyPage ? await strategyContext() : "",
        history,
        canAddToStrategy: true,
        provider: selectedProvider === "auto" ? undefined : selectedProvider 
      });
      return res.json();
    },
    onSuccess: (data) => {
      setChatMessages(prev => [...prev, {
        role: "assistant",
        content: data.response,
        provider: data.provider,
        staffers: data.staffers ?? [],
      }]);
    },
    onError: (error: Error, message) => {
      // Put the unsent question back in the box, above anything typed since.
      setChatMessages(prev => {
        const last = prev[prev.length - 1];
        return last?.role === "user" && last.content === message ? prev.slice(0, -1) : prev;
      });
      setChatInput(current => (current.trim() ? `${message}\n\n${current}` : message));
      toast({ title: "Chat failed", description: error.message, variant: "destructive" });
    },
  });

  const saveToPortalMutation = useMutation({
    mutationFn: async ({ portalId, content }: { portalId: string; content: string }) => {
      const res = await apiRequest("POST", `/api/portals/${portalId}/documents`, {
        title: `SI Research - ${new Date().toLocaleDateString()}`,
        content,
        documentType: "research",
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Saved to portal", description: "Research has been added to the customer portal" });
      setSaveDialogOpen(false);
      setMessageToSave(null);
      setSelectedPortalId("");
      queryClient.invalidateQueries({ queryKey: ["/api/portals"] });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to save", description: error.message, variant: "destructive" });
    },
  });

  const handleChatSubmit = () => {
    const message = chatInput.trim();
    if (!message || chatMutation.isPending) return;
    saveRecentSearch(message);
    setChatMessages(prev => [...prev, { role: "user", content: message }]);
    chatMutation.mutate(message);
    setChatInput("");
  };

  const handlePromptClick = (prompt: string) => {
    saveRecentSearch(prompt);
    setChatMessages(prev => [...prev, { role: "user", content: prompt }]);
    chatMutation.mutate(prompt);
  };

  const handleSaveToPortal = (message: ChatMessage) => {
    setMessageToSave(message);
    setSaveDialogOpen(true);
  };

  const confirmSaveToPortal = () => {
    if (!selectedPortalId || !messageToSave) return;
    saveToPortalMutation.mutate({
      portalId: selectedPortalId,
      content: messageToSave.content,
    });
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={setIsOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" size="sm" className="gap-2 lg:hidden" data-testid="button-global-ai-chat">
            <MessageSquareText className="w-4 h-4 text-primary" />
            <span className="hidden sm:inline">Research assistant</span>
            {chatMessages.length > 0 && (
              <Badge variant="secondary" className="ml-0.5 px-1.5">{chatMessages.length}</Badge>
            )}
          </Button>
        </SheetTrigger>
        <SheetContent className="w-full sm:w-[540px] lg:w-[600px] flex flex-col p-0">
          <div className="p-6 pb-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Sparkles className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h2 className="font-semibold text-lg">Research Assistant</h2>
                  <p className="text-xs text-muted-foreground">Powered by SI (super intelligence)</p>
                </div>
              </div>
            </div>
            <div className="mt-4">
              <Select value={selectedProvider} onValueChange={setSelectedProvider}>
                <SelectTrigger className="w-full" data-testid="select-ai-provider">
                  <SelectValue placeholder="Select SI Provider" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (Best Available)</SelectItem>
                  {availableProviders.map((p) => (
                    <SelectItem key={p} value={p}>
                      {PROVIDER_LABELS[p] ?? p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="flex-1 flex flex-col min-h-0 px-6">
            {chatMessages.length === 0 ? (
              <ScrollArea className={CHAT_SCROLL}>
                <div className="space-y-6 pb-4">
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Ask questions about your research or get help with political intelligence analysis. Sources are provided with every response.
                  </p>
                  
                  {recentSearches.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-muted-foreground" />
                        <span className="text-sm font-medium">Recent Searches</span>
                      </div>
                      <div className="space-y-1">
                        {recentSearches.map((search, i) => (
                          <button
                            key={i}
                            className="w-full text-left px-3 py-2.5 rounded-lg border border-transparent hover:border-border hover:bg-muted/50 transition-colors group flex items-center gap-2"
                            onClick={() => handlePromptClick(search)}
                            data-testid={`global-recent-search-${i}`}
                          >
                            <Search className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors flex-shrink-0" />
                            <span className="text-sm truncate">{search}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-muted-foreground" />
                      <span className="text-sm font-medium">Suggested Prompts</span>
                    </div>
                    <div className="space-y-1">
                      {SUGGESTED_PROMPTS.map((prompt, i) => (
                        <button
                          key={i}
                          className="w-full text-left px-3 py-2.5 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors group flex items-start gap-2"
                          onClick={() => handlePromptClick(prompt)}
                          data-testid={`global-suggested-prompt-${i}`}
                        >
                          <ArrowRight className="w-4 h-4 mt-0.5 text-primary flex-shrink-0" />
                          <span className="text-sm leading-relaxed">{prompt}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </ScrollArea>
            ) : (
              <ScrollArea className={CHAT_SCROLL}>
                <div className="space-y-4 pb-4">
                  {chatMessages.map((msg, i) => (
                    <div
                      key={i}
                      ref={i === chatMessages.length - 1 ? lastMessageRef : undefined}
                      className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div className="flex flex-col gap-1 max-w-[95%]">
                        {msg.role === "user" ? (
                          <div
                            className="rounded-2xl px-4 py-3 bg-primary text-primary-foreground rounded-br-md"
                            data-testid={`global-chat-message-${i}`}
                          >
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                          </div>
                        ) : (
                          <div
                            className="rounded-2xl px-4 py-3 bg-muted rounded-bl-md"
                            data-testid={`global-chat-message-${i}`}
                          >
                            <AIMessageRenderer
                              content={msg.content}
                              staffers={msg.staffers}
                              onFollowUp={(query) => {
                                saveRecentSearch(query);
                                setChatMessages(prev => [...prev, { role: "user", content: query }]);
                                chatMutation.mutate(query);
                              }}
                            />
                          </div>
                        )}
                        {msg.role === "assistant" && (
                          <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
                            <AddToStrategy
                              question={chatMessages[i - 1]?.content ?? "Research assistant answer"}
                              answer={msg.content}
                              staffers={msg.staffers ?? []}
                              prominent={onStrategyPage}
                              onView={() => setIsOpen(false)}
                            />
                            {portals.length > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 text-muted-foreground hover:text-foreground"
                                onClick={() => handleSaveToPortal(msg)}
                                data-testid={`button-save-to-portal-${i}`}
                              >
                                <Save className="mr-1.5 h-3.5 w-3.5" />
                                Save to Portal
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {chatMutation.isPending && (
                    <div className="flex justify-start">
                      <div className="bg-muted rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span className="text-sm text-muted-foreground">Thinking...</span>
                      </div>
                    </div>
                  )}
                </div>
              </ScrollArea>
            )}
          </div>

          <div className="p-4 border-t bg-muted/30">
            <div className="flex gap-2 items-end">
              <Textarea
                ref={setInputRef}
                rows={4}
                placeholder={chatMessages.length > 0 ? "Reply or ask another question..." : "Ask a question..."}
                aria-label="Your message"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleChatSubmit();
                  }
                }}
                className="min-h-[104px] flex-1 resize-none bg-background leading-relaxed"
                data-testid="input-global-chat"
              />
              <Button
                size="icon"
                onClick={handleChatSubmit}
                disabled={!chatInput.trim() || chatMutation.isPending}
                className="shrink-0"
                aria-label="Send"
                data-testid="button-send-global-chat"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">Enter to send, Shift + Enter for a new line</p>
            {chatMessages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full mt-2 text-xs text-muted-foreground"
                onClick={() => setChatMessages([])}
                data-testid="button-clear-global-chat"
              >
                Clear conversation
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ExternalLink className="w-5 h-5" />
              Save to Customer Portal
            </DialogTitle>
            <DialogDescription>
              Select a customer portal to save this research response. It will be available for your clients to view.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Select value={selectedPortalId} onValueChange={setSelectedPortalId}>
              <SelectTrigger data-testid="select-portal-for-save">
                <SelectValue placeholder="Select a portal..." />
              </SelectTrigger>
              <SelectContent>
                {portals.map((portal) => (
                  <SelectItem key={portal.id} value={portal.id}>
                    {portal.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {portals.length === 0 && (
              <p className="text-sm text-muted-foreground mt-2">
                No customer portals available. Create a portal first to save research.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={confirmSaveToPortal} 
              disabled={!selectedPortalId || saveToPortalMutation.isPending}
              data-testid="button-confirm-save-to-portal"
            >
              {saveToPortalMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  Save to Portal
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
