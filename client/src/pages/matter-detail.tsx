import { ProjectReview } from "@/components/project-review";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link, useParams } from "wouter";
import { format, formatDistanceToNow } from "date-fns";
import {
  ArrowLeft,
  Building,
  Building2,
  ExternalLink,
  File,
  FileSearch,
  FileText,
  Globe,
  Link as LinkIcon,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  User,
  Youtube,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, PageShell, SectionHeader, type HeaderStat } from "@/components/page-header";
import { ProjectReporters } from "@/components/reporters-panel";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { friendlyError } from "@/lib/api-errors";
import type { Matter, ResearchConversation, ResearchDocument, ResearchMessage } from "@shared/schema";

const DOC_TYPES: Record<string, { label: string; icon: typeof Globe }> = {
  url: { label: "Web page", icon: Globe },
  media_reference: { label: "Reference only", icon: Globe },
  article: { label: "Article", icon: Globe },
  youtube: { label: "YouTube video", icon: Youtube },
  pdf: { label: "PDF", icon: File },
  docx: { label: "Word document", icon: File },
  agent: { label: "Web research", icon: Search },
  extract: { label: "Pulled from pages", icon: FileSearch },
};
const docType = (t: string) => DOC_TYPES[t] ?? { label: "Document", icon: FileText };
const host = (u: string | null) => {
  if (!u) return null;
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
};
const ago = (d: Date | string | null | undefined) => (d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : null);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

type ResearchTab = "entity" | "question" | "extract";

const EXAMPLE_QUESTIONS = [
  "What are the main arguments against this?",
  "Who has spoken publicly about it?",
  "What has Congress done on this lately?",
];

export default function MatterDetailPage() {
  const params = useParams();
  const matterId = params.id as string;
  const { toast } = useToast();

  const [addLinkOpen, setAddLinkOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [researchOpen, setResearchOpen] = useState(false);
  const [researchTab, setResearchTab] = useState<ResearchTab>("entity");
  const [entityName, setEntityName] = useState("");
  const [entityType, setEntityType] = useState<"person" | "organization" | "company">("person");
  const [question, setQuestion] = useState("");
  const [extractUrls, setExtractUrls] = useState("");
  const [extractPrompt, setExtractPrompt] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ResearchDocument | null>(null);

  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [streamingResponse, setStreamingResponse] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  // "New conversation" opens a blank composer; the conversation itself is
  // only saved once the first question is sent, so no empty ones pile up.
  const [draft, setDraft] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const matterQuery = useQuery<Matter>({ queryKey: ["/api/matters", matterId] });
  const { data: matter } = matterQuery;
  const notFound = matterQuery.isError && /^(404|403)\b/.test(matterQuery.error?.message ?? "");

  const docsQuery = useQuery<ResearchDocument[]>({
    queryKey: ["/api/matters", matterId, "documents"],
    enabled: !!matter,
  });
  const invalidScope = docsQuery.data?.some(doc => doc.clientId !== matter?.clientId || doc.matterId !== matterId);
  const documents = invalidScope ? [] : docsQuery.data ?? [];

  const convsQuery = useQuery<ResearchConversation[]>({
    queryKey: ["/api/matters", matterId, "conversations"],
    enabled: !!matter,
  });
  const conversations = useMemo(
    () =>
      [...(convsQuery.data ?? [])].sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      ),
    [convsQuery.data],
  );

  // Open the newest conversation by default so the chat isn't a blank panel.
  useEffect(() => {
    if (!selectedConversation && !draft && conversations.length > 0) setSelectedConversation(conversations[0].id);
  }, [conversations, selectedConversation, draft]);

  const messagesQuery = useQuery<ResearchMessage[]>({
    queryKey: ["/api/conversations", selectedConversation, "messages"],
    enabled: !!selectedConversation,
  });
  const messages = messagesQuery.data ?? [];

  const refreshProjectLists = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/matters", matterId, "documents"] });
    // The list page shows per-project counts.
    queryClient.invalidateQueries({ queryKey: ["/api/matters"], exact: true });
  };

  const addDocument = useMutation({
    mutationFn: async (docUrl: string) => {
      const res = await apiRequest("POST", `/api/matters/${matterId}/documents/url`, { url: docUrl });
      return (await res.json()) as ResearchDocument;
    },
    onSuccess: (doc) => {
      refreshProjectLists();
      setAddLinkOpen(false);
      setUrl("");
      toast({ title: "Added to the project", description: doc?.title });
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't add that link", description: friendlyError(err), variant: "destructive" });
    },
  });

  const deleteDocument = useMutation({
    mutationFn: (id: string) => apiRequest("DELETE", `/api/documents/${id}`),
    onSuccess: (_res, id) => {
      queryClient.setQueryData<ResearchDocument[]>(["/api/matters", matterId, "documents"], (old) =>
        old?.filter((d) => d.id !== id),
      );
      refreshProjectLists();
      setPendingDelete(null);
      toast({ title: "Document removed" });
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't remove the document", description: friendlyError(err), variant: "destructive" });
    },
  });

  const research = useMutation({
    mutationFn: async (job: { kind: ResearchTab }) => {
      const path =
        job.kind === "entity" ? "research/entity" : job.kind === "extract" ? "research/extract" : "research/agent-query";
      const body =
        job.kind === "entity"
          ? { entityName: entityName.trim(), entityType }
          : job.kind === "extract"
            ? {
                urls: extractUrls
                  .split("\n")
                  .map((u) => u.trim())
                  .filter(Boolean),
                prompt: extractPrompt.trim(),
              }
            : { prompt: question.trim() };
      const res = await apiRequest("POST", `/api/matters/${matterId}/${path}`, body);
      return (await res.json()) as ResearchDocument;
    },
    onSuccess: (doc, job) => {
      refreshProjectLists();
      setResearchOpen(false);
      if (job.kind === "entity") setEntityName("");
      if (job.kind === "question") setQuestion("");
      if (job.kind === "extract") {
        setExtractUrls("");
        setExtractPrompt("");
      }
      toast({ title: "Research saved to the project", description: doc?.title });
    },
    onError: (err: Error) => {
      toast({ title: "The research didn't finish", description: friendlyError(err), variant: "destructive" });
    },
  });

  // Named after its first question, so the list reads like a set of topics.
  const createConversation = useMutation({
    mutationFn: async (firstQuestion: string) => {
      const oneLine = firstQuestion.replace(/\s+/g, " ").trim();
      const title = oneLine.length > 70 ? `${oneLine.slice(0, 67).trimEnd()}…` : oneLine;
      const res = await apiRequest("POST", `/api/matters/${matterId}/conversations`, {
        title: title || `Conversation, ${format(new Date(), "MMM d, h:mm a")}`,
      });
      return (await res.json()) as ResearchConversation;
    },
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ["/api/matters", matterId, "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["/api/matters"], exact: true });
      setSelectedConversation(conv.id);
      setDraft(false);
    },
  });

  const startNewConversation = () => {
    setSelectedConversation(null);
    setDraft(true);
    setMessageInput("");
    requestAnimationFrame(() => composerRef.current?.focus());
  };

  const sendMessage = async () => {
    const asked = messageInput.trim();
    if (!asked || isStreaming) return;

    setMessageInput("");
    setIsStreaming(true);
    setStreamingResponse("");
    setPendingQuestion(asked);

    let convId = selectedConversation;
    if (!convId) {
      try {
        convId = (await createConversation.mutateAsync(asked)).id;
      } catch (err) {
        setPendingQuestion(null);
        setIsStreaming(false);
        setMessageInput(asked);
        toast({
          title: "Couldn't start a conversation",
          description: friendlyError(err as Error),
          variant: "destructive",
        });
        return;
      }
    }
    const refreshMessages = () =>
      queryClient.invalidateQueries({ queryKey: ["/api/conversations", convId, "messages"] });

    let failed: string | null = null;
    try {
      const response = await fetch(`/api/conversations/${convId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ question: asked }),
      });
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        let message = "We couldn't get an answer just now. Try again in a moment.";
        try {
          const parsed = JSON.parse(text);
          if (typeof parsed?.message === "string" && response.status < 500) message = parsed.message;
        } catch {
          // keep the plain message
        }
        throw new Error(message);
      }

      // Server-sent events: chunks can split a line, so buffer until "\n".
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const handleLine = (line: string) => {
        if (!line.startsWith("data: ")) return;
        let data: { content?: string; done?: boolean; error?: string };
        try {
          data = JSON.parse(line.slice(6));
        } catch {
          return;
        }
        if (data.content) setStreamingResponse((prev) => prev + data.content);
        if (data.error) failed = data.error;
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl = buffer.indexOf("\n");
        while (nl !== -1) {
          handleLine(buffer.slice(0, nl).replace(/\r$/, ""));
          buffer = buffer.slice(nl + 1);
          nl = buffer.indexOf("\n");
        }
      }
      buffer += decoder.decode();
      if (buffer) handleLine(buffer);
    } catch (err) {
      failed = err instanceof Error ? err.message : "We couldn't get an answer just now.";
    } finally {
      // The server saved the question (and the answer, if it finished).
      await refreshMessages();
      setStreamingResponse("");
      setPendingQuestion(null);
      setIsStreaming(false);
    }
    if (failed) {
      toast({ title: "The answer didn't finish", description: failed, variant: "destructive" });
      setMessageInput((cur) => cur || asked);
    }
  };

  useEffect(() => {
    // Scroll only the chat panel. scrollIntoView would also scroll the page
    // and push the project header out of view.
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingResponse, pendingQuestion, selectedConversation, messagesQuery.isLoading]);

  if (notFound) {
    return (
      <PageShell>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-xl border bg-card px-6 py-12 text-center shadow-sm" data-testid="matter-not-found">
          <FileSearch className="h-10 w-10 text-muted-foreground" />
          <h1 className="mt-4 text-lg font-bold tracking-tight text-foreground">This project isn't here</h1>
          <p className="mt-1 text-sm text-muted-foreground">It may have been deleted, or the link belongs to another firm.</p>
          <Button asChild className="mt-5">
            <Link href="/matters">See all projects</Link>
          </Button>
        </div>
      </PageShell>
    );
  }

  if (matterQuery.isError && !matter) {
    return (
      <PageShell>
        <div className="mx-auto flex max-w-lg flex-col items-center rounded-xl border bg-card px-6 py-12 text-center shadow-sm" role="alert">
          <p className="text-base font-semibold text-foreground">We couldn't load this project</p>
          <p className="mt-1 text-sm text-muted-foreground">This is usually a brief hiccup on our side. Try again in a moment.</p>
          <Button variant="outline" className="mt-4" onClick={() => matterQuery.refetch()} disabled={matterQuery.isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${matterQuery.isFetching ? "animate-spin" : ""}`} />
            Try again
          </Button>
        </div>
      </PageShell>
    );
  }

  const lastActivity = [
    matter?.updatedAt,
    documents[0]?.createdAt,
    conversations[0]?.createdAt,
    messages[messages.length - 1]?.createdAt,
  ]
    .filter(Boolean)
    .map((d) => new Date(d as Date | string))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  const stats = (
    [
      docsQuery.data ? { label: plural(documents.length, "document"), tone: "primary", testId: "stat-documents" } : null,
      convsQuery.data ? { label: plural(conversations.length, "conversation"), testId: "stat-conversations" } : null,
      matter && lastActivity ? { label: `Active ${ago(lastActivity)}`, testId: "stat-active" } : null,
    ] as (HeaderStat | null)[]
  ).filter((x): x is HeaderStat => x !== null);

  const currentConv = conversations.find((c) => c.id === selectedConversation);
  // The start screen (composer up top, where it can't be missed) shows for a
  // new conversation and for one with nothing asked yet.
  const showStart =
    !!matter &&
    !convsQuery.isLoading &&
    !pendingQuestion &&
    (!selectedConversation || (messagesQuery.isSuccess && messages.length === 0));
  const readableCount = documents.filter(d => d.type !== "media_reference").length;
  const sourcesLine =
    readableCount > 0
      ? `Answers draw on the ${plural(readableCount, "document")} saved here, plus Congress.gov when you name a bill.`
      : documents.length ? "Only references saved. Answers cannot use the linked pages as document text." : "Nothing saved here yet, so answers come from a web search. Save links for answers grounded in your sources.";

  const composer = (large: boolean) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        sendMessage();
      }}
      className="flex items-end gap-2"
    >
      <Textarea
        ref={composerRef}
        placeholder={large ? "What do you want to know? For example, who is pushing this and why?" : "Ask a follow-up…"}
        value={messageInput}
        onChange={(e) => setMessageInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            sendMessage();
          }
        }}
        disabled={isStreaming}
        rows={large ? 3 : 1}
        className={`resize-none bg-card ${large ? "min-h-[84px] text-[15px]" : "max-h-40 min-h-[40px]"}`}
        aria-label="Your question"
        data-testid="input-chat-message"
      />
      <Button
        type="submit"
        size={large ? "default" : "icon"}
        className={large ? "h-10 shrink-0" : "h-10 w-10 shrink-0"}
        disabled={isStreaming || !messageInput.trim()}
        aria-label="Send"
        data-testid="button-send-message"
      >
        {isStreaming ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        {large && <span className="ml-2">Ask</span>}
      </Button>
    </form>
  );
  const canResearch =
    researchTab === "entity"
      ? !!entityName.trim()
      : researchTab === "question"
        ? !!question.trim()
        : !!extractUrls.trim() && !!extractPrompt.trim();

  return (
    <PageShell>
      <Button
        asChild
        variant="ghost"
        size="sm"
        className="-ml-2 mb-2 h-8 px-2 text-muted-foreground hover:text-foreground"
      >
        <Link href="/matters" data-testid="button-back-to-matters">
          <ArrowLeft className="mr-1.5 h-4 w-4" />
          All projects
        </Link>
      </Button>

      <PageHeader
        variant="band"
        icon="research"
        eyebrow="Research project"
        title={
          matter ? (
            <span className="break-words">{matter.name}</span>
          ) : (
            <span aria-label="Loading project" className="inline-block h-8 w-72 max-w-full animate-pulse rounded-md bg-white/15 align-middle" />
          )
        }
        description={
          matter?.description ||
          (matter ? undefined : <span className="inline-block h-4 w-96 max-w-full animate-pulse rounded bg-white/10 align-middle" />)
        }
        stats={stats}
        actions={
          matter && (
            <>
              <Button variant="outline" onClick={() => setResearchOpen(true)} data-testid="button-agent-research">
                <Search className="mr-2 h-4 w-4" />
                Research on the web
              </Button>
              <Button onClick={() => setAddLinkOpen(true)} data-testid="button-add-document">
                <Plus className="mr-2 h-4 w-4" />
                Add a link
              </Button>
            </>
          )
        }
      />

      {matter && matter.id === matterId && !invalidScope && docsQuery.isSuccess && (
        <ProjectReview matter={matter} documents={documents} busy={docsQuery.isFetching} refresh={() => void docsQuery.refetch()} />
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-xl border bg-card p-4 shadow-sm" aria-labelledby="docs-heading">
            <SectionHeader
              title={<span id="docs-heading">Documents</span>}
              count={docsQuery.data ? documents.length : null}
              description="What answers in this project draw on."
            />
            {docsQuery.isLoading || !matter ? (
              <ListSkeleton rows={3} />
            ) : docsQuery.isError || invalidScope ? (
              <InlineRetry label="We couldn't load the documents." onRetry={() => docsQuery.refetch()} />
            ) : documents.length === 0 ? (
              <div className="rounded-lg border border-dashed px-4 py-6 text-center" data-testid="empty-documents">
                <p className="text-sm font-semibold text-foreground">Nothing saved yet</p>
                <p className="mt-1 text-sm text-muted-foreground">Add a link to a page or video, or run web research on a person or question.</p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <Button size="sm" onClick={() => setAddLinkOpen(true)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add a link
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setResearchOpen(true)}>
                    <Search className="mr-1.5 h-3.5 w-3.5" />
                    Research
                  </Button>
                </div>
              </div>
            ) : (
              <ul className="-mx-1 max-h-[26rem] space-y-1 overflow-y-auto px-1">
                {documents.map((doc) => {
                  const t = docType(doc.type);
                  const site = host(doc.sourceUrl);
                  return (
                    <li
                      key={doc.id}
                      className="group flex items-start gap-3 rounded-lg p-2 hover:bg-muted/60"
                      data-testid={`doc-item-${doc.id}`}
                    >
                      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[#078ACB]/10 text-[#078ACB]">
                        <t.icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground" title={doc.title}>
                          {doc.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {t.label}
                          {site && ` · ${site}`}
                          {doc.createdAt && ` · ${ago(doc.createdAt)}`}
                        </p>
                        {doc.summary && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{doc.summary}</p>}
                      </div>
                      <div className="flex shrink-0 items-center">
                        {doc.sourceUrl && /^https?:\/\//i.test(doc.sourceUrl) && (
                          <Button asChild size="icon" variant="ghost" className="h-7 w-7 text-muted-foreground">
                            <a href={doc.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open ${doc.title}`}>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </Button>
                        )}
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                          onClick={() => setPendingDelete(doc)}
                          aria-label={`Remove ${doc.title}`}
                          data-testid={`button-delete-doc-${doc.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-xl border bg-card p-4 shadow-sm" aria-labelledby="convs-heading">
            <SectionHeader
              title={<span id="convs-heading">Conversations</span>}
              count={convsQuery.data ? conversations.length : null}
              actions={
                matter && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={startNewConversation}
                    disabled={isStreaming}
                    data-testid="button-new-conversation"
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    New
                  </Button>
                )
              }
            />
            {convsQuery.isLoading || !matter ? (
              <ListSkeleton rows={2} />
            ) : convsQuery.isError ? (
              <InlineRetry label="We couldn't load the conversations." onRetry={() => convsQuery.refetch()} />
            ) : conversations.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">No conversations yet. Ask your first question on the right.</p>
            ) : (
              <ul className="-mx-1 max-h-72 space-y-1 overflow-y-auto px-1">
                {conversations.map((conv) => {
                  const on = conv.id === selectedConversation;
                  return (
                    <li key={conv.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(false);
                          setSelectedConversation(conv.id);
                        }}
                        disabled={isStreaming && !on}
                        aria-current={on ? "true" : undefined}
                        className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                          on
                            ? "bg-[#078ACB]/10 font-semibold text-foreground ring-1 ring-inset ring-[#078ACB]/30"
                            : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                        }`}
                        data-testid={`button-conversation-${conv.id}`}
                      >
                        <MessageCircle className={`h-4 w-4 shrink-0 ${on ? "text-[#078ACB]" : ""}`} />
                        <span className="min-w-0 flex-1 truncate">{conv.title}</span>
                        {conv.createdAt && (
                          <span className="shrink-0 text-xs font-normal text-muted-foreground">
                            {format(new Date(conv.createdAt), "MMM d")}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {matter && (
            <section className="rounded-xl border bg-card p-4 shadow-sm" aria-labelledby="reporters-heading">
              <SectionHeader
                title={<span id="reporters-heading">Who has reported on this</span>}
                description="Bylines from the news you already collect. Nothing is sent to a news site."
              />
              <ProjectReporters key={matter.id} topic={matter.name} />
            </section>
          )}
        </div>

        <section
          className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm ${
            showStart ? "" : "h-[max(24rem,calc(100dvh-23rem))] max-h-[760px] lg:sticky lg:top-20"
          }`}
          aria-label="Ask about this project"
        >
          {!matter || convsQuery.isLoading ? (
            <div className="flex-1 space-y-4 p-5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : showStart ? (
            <div className="p-5 sm:p-6" data-testid="chat-empty">
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#14253D] text-white shadow-md dark:bg-[#078ACB]">
                  <MessageCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    {currentConv && !draft ? currentConv.title : "Ask about this project"}
                  </h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">{sourcesLine}</p>
                </div>
              </div>
              <div className="mt-4">{composer(true)}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {EXAMPLE_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setMessageInput(q);
                      composerRef.current?.focus();
                    }}
                    className="rounded-full border bg-background px-3 py-1 text-xs font-medium text-muted-foreground transition hover:border-[#078ACB]/50 hover:text-foreground"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-foreground">{currentConv?.title ?? "Conversation"}</h2>
                  <p className="text-xs text-muted-foreground">{sourcesLine}</p>
                </div>
              </div>

              <div ref={chatScrollRef} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {messagesQuery.isLoading && !pendingQuestion ? (
                  <div className="space-y-4">
                    <Skeleton className="ml-auto h-10 w-1/2 rounded-lg" />
                    <Skeleton className="h-20 w-3/4 rounded-lg" />
                  </div>
                ) : messagesQuery.isError && !pendingQuestion ? (
                  <InlineRetry label="We couldn't load this conversation." onRetry={() => messagesQuery.refetch()} />
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg) => (
                      <Bubble key={msg.id} role={msg.role} content={msg.content} testId={`message-${msg.id}`} />
                    ))}
                    {pendingQuestion && <Bubble role="user" content={pendingQuestion} />}
                    {streamingResponse && <Bubble role="assistant" content={streamingResponse} />}
                    {isStreaming && !streamingResponse && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {documents.length > 0 ? "Reading your documents…" : "Searching the web…"}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="border-t bg-muted/30 p-3">{composer(false)}</div>
            </>
          )}
        </section>
      </div>

      <Dialog open={addLinkOpen} onOpenChange={(o) => !addDocument.isPending && setAddLinkOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a link</DialogTitle>
            <DialogDescription>
              Paste a web page or a YouTube video. We save the text (or the video's transcript) and a short summary.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim() && !addDocument.isPending) addDocument.mutate(url.trim());
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="doc-url">Link</Label>
              <div className="relative">
                <LinkIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="doc-url"
                  type="url"
                  inputMode="url"
                  className="pl-9"
                  data-testid="input-document-url"
                  placeholder="https://"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  required
                  autoFocus
                />
              </div>
            </div>
            <Button type="submit" className="w-full" disabled={addDocument.isPending || !url.trim()} data-testid="button-submit-document">
              {addDocument.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Reading the page… this can take a minute
                </>
              ) : (
                "Add to project"
              )}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={researchOpen} onOpenChange={(o) => !research.isPending && setResearchOpen(o)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Research on the web</DialogTitle>
            <DialogDescription>The findings are saved to this project as a document you can ask about.</DialogDescription>
          </DialogHeader>
          <Tabs value={researchTab} onValueChange={(v) => setResearchTab(v as ResearchTab)} className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="entity" disabled={research.isPending}>
                Someone
              </TabsTrigger>
              <TabsTrigger value="question" disabled={research.isPending}>
                A question
              </TabsTrigger>
              <TabsTrigger value="extract" disabled={research.isPending}>
                From pages
              </TabsTrigger>
            </TabsList>
            <TabsContent value="entity" className="mt-4 space-y-4">
              <p className="text-sm text-muted-foreground">Look up a person, organization or company and gather the key details.</p>
              <div className="space-y-2">
                <Label htmlFor="entityName">Name</Label>
                <Input
                  id="entityName"
                  data-testid="input-entity-name"
                  placeholder="e.g., a staffer, a trade association, a company"
                  value={entityName}
                  onChange={(e) => setEntityName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="entityType">Who is it?</Label>
                <Select value={entityType} onValueChange={(v) => setEntityType(v as typeof entityType)}>
                  <SelectTrigger id="entityType" data-testid="select-entity-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="person">
                      <span className="flex items-center gap-2">
                        <User className="h-4 w-4" /> A person (staffer, official, lobbyist)
                      </span>
                    </SelectItem>
                    <SelectItem value="organization">
                      <span className="flex items-center gap-2">
                        <Building className="h-4 w-4" /> An organization (PAC, advocacy group)
                      </span>
                    </SelectItem>
                    <SelectItem value="company">
                      <span className="flex items-center gap-2">
                        <Building2 className="h-4 w-4" /> A company
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </TabsContent>
            <TabsContent value="question" className="mt-4 space-y-4">
              <p className="text-sm text-muted-foreground">Ask a research question and we'll gather the answer from the web.</p>
              <div className="space-y-2">
                <Label htmlFor="agentPrompt">Question</Label>
                <Textarea
                  id="agentPrompt"
                  data-testid="input-agent-prompt"
                  placeholder="e.g., Which companies lobbied on drug pricing this year, and what did they ask for?"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                />
              </div>
            </TabsContent>
            <TabsContent value="extract" className="mt-4 space-y-4">
              <p className="text-sm text-muted-foreground">Pull specific details out of pages you already know about.</p>
              <div className="space-y-2">
                <Label htmlFor="extractUrls">Links (one per line)</Label>
                <Textarea
                  id="extractUrls"
                  data-testid="input-extract-urls"
                  placeholder={"https://example.com/board\nhttps://example.com/leadership"}
                  value={extractUrls}
                  onChange={(e) => setExtractUrls(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="extractPrompt">What to pull out</Label>
                <Textarea
                  id="extractPrompt"
                  data-testid="input-extract-prompt"
                  placeholder="e.g., Every board member, their title and other affiliations"
                  value={extractPrompt}
                  onChange={(e) => setExtractPrompt(e.target.value)}
                  rows={2}
                />
              </div>
            </TabsContent>
          </Tabs>
          <Button
            className="w-full"
            disabled={research.isPending || !canResearch}
            onClick={() => research.mutate({ kind: researchTab })}
            data-testid="button-submit-research"
          >
            {research.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Researching… this can take a minute
              </>
            ) : (
              <>
                <Search className="mr-2 h-4 w-4" />
                {researchTab === "entity" ? "Look them up" : researchTab === "question" ? "Research it" : "Pull it out"}
              </>
            )}
          </Button>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!pendingDelete} onOpenChange={(o) => !o && !deleteDocument.isPending && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this document?</AlertDialogTitle>
            <AlertDialogDescription>
              "{pendingDelete?.title}" will be removed from this project. The original page isn't affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteDocument.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteDocument.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (pendingDelete) deleteDocument.mutate(pendingDelete.id);
              }}
              data-testid="button-confirm-delete-doc"
            >
              {deleteDocument.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageShell>
  );
}

// The server streams "[Searching the web…]" status lines into the answer;
// they help while it's working but read as clutter once it's done.
const STATUS_LINE = /^\[(?:Searching|Checking)[^\]\n]*\]\s*$/gm;

function Bubble({ role, content, testId }: { role: string; content: string; testId?: string }) {
  const mine = role === "user";
  if (mine) {
    return (
      <div className="flex justify-end" data-testid={testId}>
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-[#14253D] px-4 py-2.5 text-sm text-white shadow-sm dark:bg-[#078ACB]">
          <p className="whitespace-pre-wrap break-words leading-relaxed">{content}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex justify-start" data-testid={testId}>
      <div className="min-w-0 max-w-[92%] rounded-2xl rounded-bl-md border bg-background px-4 py-3 text-foreground shadow-sm">
        <div className="prose prose-sm max-w-none break-words dark:prose-invert prose-headings:mb-2 prose-headings:mt-4 prose-headings:text-[15px] prose-headings:font-bold prose-p:my-2 prose-a:text-[#078ACB] prose-li:my-0.5 prose-table:my-3 prose-th:px-2 prose-td:px-2 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&_table]:block [&_table]:overflow-x-auto">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
            }}
          >
            {content.replace(STATUS_LINE, "").trim()}
          </ReactMarkdown>
        </div>
      </div>
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-3" aria-busy="true">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3">
          <Skeleton className="h-8 w-8 rounded-md" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

function InlineRetry({ label, onRetry }: { label: string; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-3 py-3 text-sm" role="alert">
      <span className="text-muted-foreground">{label}</span>
      <Button size="sm" variant="outline" className="h-8" onClick={onRetry}>
        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
        Try again
      </Button>
    </div>
  );
}
