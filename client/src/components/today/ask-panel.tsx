import { useState } from "react";
import { Link } from "wouter";
import { Loader2, MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAskBrief } from "@/components/briefs/ask-box";
import { openAIChat } from "@/components/global-ai-chat";
import { GetAhead } from "@/components/today/setup-cards";
import { TEXT_LINK } from "@/components/workspace";
import { useFirmSetup } from "@/hooks/use-firm-setup";

// Ask from Today: the same cited-answer flow as the "Should I be worried?"
// page, without its client and context options (linked underneath).
export function AskPanel() {
  const [question, setQuestion] = useState("");
  const ask = useAskBrief();
  const { data: setup } = useFirmSetup();
  const trimmed = question.trim();
  const ready = trimmed.length >= 3 && !ask.isPending;
  const submit = () => {
    if (ready) ask.mutate({ question: trimmed });
  };

  return (
    <section className="rounded-lg border border-[#c9ddeb] bg-[#edf4f9] p-[17px] dark:border-primary/30 dark:bg-primary/10" data-testid="panel-ask">
      <h2 className="flex items-center gap-2 text-[16px] font-bold leading-tight tracking-[-0.2px]">
        <MessageCircleQuestion className="h-[17px] w-[17px] text-primary" aria-hidden />
        Should I be worried?
      </h2>
      <p className="mt-1.5 text-[13px] text-muted-foreground">Ask for a calm, cited answer.</p>
      <form
        className="my-3 rounded-md border border-[#c9ddeb] bg-card p-[11px] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#71b6e2] dark:border-border"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          rows={2}
          maxLength={1000}
          aria-label="Ask a policy question"
          placeholder="Paste a headline, link or bill…"
          className="block w-full resize-none bg-transparent text-[13px] placeholder:text-muted-foreground focus-visible:!outline-none max-[760px]:text-[16px]"
          data-testid="input-today-ask"
        />
        <div className="mt-1 flex justify-end">
          <Button type="submit" size="sm" disabled={!ready} data-testid="button-today-ask">
            {ask.isPending && <Loader2 className="animate-spin" />}
            {ask.isPending ? "Starting…" : "Ask"}
          </Button>
        </div>
      </form>
      <GetAhead clients={setup?.clients ?? []} />
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        <button type="button" className={TEXT_LINK} onClick={() => openAIChat()} data-testid="button-ask-question">
          Open the Research assistant
        </button>
        <Link href="/briefs" className={TEXT_LINK}>
          Add a client or context
        </Link>
      </div>
    </section>
  );
}
