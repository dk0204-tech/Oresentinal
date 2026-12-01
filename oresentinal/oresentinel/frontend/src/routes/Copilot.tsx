import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Bot,
  Check,
  Database,
  Loader2,
  MessageSquarePlus,
  ShieldCheck,
  Square,
  Trash2,
  Wrench,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ApiError, streamCopilotMessage } from "../services/api";
import { useConversations, useConversation, useMeta, useSuggestions } from "../services/queries";
import {
  Badge,
  Button,
  Empty,
  IconButton,
  InlineStatus,
  OriginBadge,
  Panel,
  SectionTitle,
  Skeleton,
  Textarea,
  cn,
} from "../components/ui";
import { formatDateTime } from "../lib/format";

function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={index} className="font-medium text-mineral">
            {part.slice(2, -2)}
          </strong>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function MarkdownText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1 text-[12px] leading-relaxed text-mineral/90">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={index} className="h-1.5" />;
        if (trimmed.startsWith("### ")) {
          return (
            <div key={index} className="pt-1.5 text-[10px] uppercase tracking-[0.12em] text-copper/80">
              {trimmed.slice(4)}
            </div>
          );
        }
        if (trimmed.startsWith("- ")) {
          return (
            <div key={index} className="flex gap-1.5 pl-1">
              <span className="mt-[7px] h-[3px] w-[3px] shrink-0 bg-muted" aria-hidden />
              <span>
                <Inline text={trimmed.slice(2)} />
              </span>
            </div>
          );
        }
        return (
          <p key={index}>
            <Inline text={trimmed} />
          </p>
        );
      })}
    </div>
  );
}

export default function Copilot() {
  const queryClient = useQueryClient();
  const meta = useMeta();
  const suggestions = useSuggestions();
  const conversations = useConversations();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [tools, setTools] = useState<{ name: string; status: string; summary: string }[]>([]);
  const [sources, setSources] = useState<{ type: string; id: string; label: string; data_origin?: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const conversation = useConversation(selectedId);
  const messages = conversation.data?.messages ?? [];

  useEffect(() => {
    if (selectedId === null && conversations.data?.conversations.length) {
      setSelectedId(conversations.data.conversations[0].id);
    }
  }, [conversations.data, selectedId]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages.length, streamText]);

  async function newConversation() {
    const created = await api.createConversation();
    await queryClient.invalidateQueries({ queryKey: ["conversations"] });
    setSelectedId(created.id);
    setStreamText("");
    setTools([]);
    setSources([]);
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;
    setInput("");
    setError(null);
    let conversationId = selectedId;
    try {
      if (!conversationId) {
        const created = await api.createConversation(content.slice(0, 60));
        conversationId = created.id;
        setSelectedId(created.id);
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }
      setStreaming(true);
      setStreamText("");
      setTools([]);
      setSources([]);
      const controller = new AbortController();
      abortRef.current = controller;
      await streamCopilotMessage(
        conversationId,
        content,
        (event) => {
          if (event.type === "delta" && event.text) setStreamText((current) => current + event.text);
          if (event.type === "tool" && event.name) {
            const toolName = event.name;
            setTools((current) => [
              ...current.filter((tool) => tool.name !== toolName),
              { name: toolName, status: event.status ?? "done", summary: event.summary ?? "" },
            ]);
          }
          if (event.type === "sources" && event.sources) setSources(event.sources);
          if (event.type === "error") setError(event.message ?? "The assistant stopped unexpectedly.");
        },
        controller.signal,
      );
    } catch (caught) {
      if ((caught as Error)?.name !== "AbortError") {
        setError(caught instanceof ApiError ? caught.message : "The message could not be sent.");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      setStreamText("");
      if (conversationId) {
        await queryClient.invalidateQueries({ queryKey: ["conversation", conversationId] });
        await queryClient.invalidateQueries({ queryKey: ["conversations"] });
      }
    }
  }

  const providerConfigured = meta.data?.copilot.configured ?? false;
  const mode = meta.data?.copilot.mode ?? "local-summarizer";

  return (
    <div className="workspace-page">
      <SectionTitle
        eyebrow="Decision assistance"
        title="Copilot"
        description="Ask about the records this deployment holds. Answers are grounded in read-only tool calls, and every source is listed."
        action={
          <div className="flex items-center gap-1.5">
            <Badge tone={providerConfigured ? "healthy" : "info"} dot>
              {providerConfigured ? `Provider · ${meta.data?.copilot.model ?? "configured"}` : "Local summariser"}
            </Badge>
            <Button variant="secondary" size="sm" onClick={newConversation}>
              <MessageSquarePlus size={12} /> New
            </Button>
          </div>
        }
      />

      <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-[220px_1fr] xl:grid-cols-[220px_1fr_260px]">
        <Panel title="Conversations" bodyClassName="p-0" className="hidden lg:flex">
          {conversations.data?.conversations.length ? (
            <ul className="max-h-[520px] overflow-y-auto">
              {conversations.data.conversations.map((item) => (
                <li key={item.id} className="group relative border-b border-line/40">
                  <button
                    onClick={() => {
                      setSelectedId(item.id);
                      setStreamText("");
                      setTools([]);
                      setSources([]);
                      setError(null);
                    }}
                    className={cn(
                      "block w-full px-3 py-2 text-left transition-colors hover:bg-elevated/40",
                      item.id === selectedId && "bg-elevated/60",
                    )}
                  >
                    <span className="block truncate pr-5 text-[11.5px] text-mineral/90">{item.title}</span>
                    <span className="mono mt-0.5 block text-[9px] text-muted/50">
                      {item.message_count} messages · {formatDateTime(item.updated_at)}
                    </span>
                  </button>
                  <button
                    aria-label="Delete conversation"
                    onClick={async () => {
                      await api.deleteConversation(item.id);
                      if (selectedId === item.id) setSelectedId(null);
                      queryClient.invalidateQueries({ queryKey: ["conversations"] });
                    }}
                    className="absolute right-1.5 top-2 hidden text-muted/50 hover:text-critical group-hover:block"
                  >
                    <Trash2 size={11} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-4 text-[11px] text-muted">No conversations yet.</p>
          )}
        </Panel>

        <Panel className="flex min-h-[560px] flex-col" bodyClassName="flex min-h-0 flex-1 flex-col p-0">
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4">
            {!messages.length && !streaming ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <div className="flex h-10 w-10 items-center justify-center border border-line/60">
                  <Bot size={18} className="text-copper/70" />
                </div>
                <div>
                  <p className="text-[14px] text-mineral">Ask about the record</p>
                  <p className="mt-1 max-w-[44ch] text-[11.5px] leading-relaxed text-muted">
                    The assistant can read detections, assessments, incidents, analytics and system health. It cannot
                    change records, acknowledge alerts or command any equipment.
                  </p>
                </div>
                <div className="mt-1 flex max-w-[520px] flex-wrap justify-center gap-1.5">
                  {(suggestions.data?.suggestions ?? []).map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => send(suggestion)}
                      className="border border-line/60 px-2.5 py-1.5 text-left text-[11px] text-muted transition-colors hover:border-copper/40 hover:text-mineral"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "max-w-[86%] border px-3 py-2.5",
                      message.role === "user"
                        ? "ml-auto border-copper/25 bg-copper/[0.06]"
                        : "border-line/60 bg-elevated/20",
                    )}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[9.5px] uppercase tracking-[0.12em] text-muted/60">
                      {message.role === "user" ? "You" : "Copilot"}
                      {message.role === "assistant" ? (
                        <span className="mono normal-case tracking-normal text-muted/40">{message.provider}</span>
                      ) : null}
                      <span className="mono ml-auto normal-case tracking-normal">{formatDateTime(message.created_at)}</span>
                    </div>
                    {message.content ? (
                      <MarkdownText content={message.content} />
                    ) : (
                      <div className="text-[12px] leading-relaxed text-mineral/90">
                        {message.status === "ERROR" ? "No answer was produced." : "—"}
                      </div>
                    )}
                    {message.tool_calls?.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {message.tool_calls.map((tool, index) => (
                          <span
                            key={`${tool.name}-${index}`}
                            title={tool.summary}
                            className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9px] text-muted/70"
                          >
                            <Wrench size={9} /> {tool.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {message.sources?.length ? (
                      <div className="mt-1.5 border-t border-line/40 pt-1.5">
                        <div className="text-[9px] uppercase tracking-[0.1em] text-muted/50">Sources</div>
                        <div className="mt-0.5 flex flex-wrap gap-1.5">
                          {message.sources.map((source) => (
                            <span key={`${source.type}-${source.id}`} className="inline-flex items-center gap-1 text-[9.5px] text-muted">
                              <Database size={9} /> {source.label}
                              {source.data_origin ? <OriginBadge origin={source.data_origin as never} compact /> : null}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {message.error ? <p className="mt-1 text-[10px] text-critical">{message.error}</p> : null}
                  </div>
                ))}

                {streaming ? (
                  <div className="max-w-[86%] border border-line/60 bg-elevated/20 px-3 py-2.5">
                    <div className="mb-1 flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.12em] text-muted/60">
                      <Loader2 size={10} className="animate-spin" /> Copilot
                    </div>
                    {streamText ? (
                      <MarkdownText content={streamText} />
                    ) : (
                      <div className="text-[12px] leading-relaxed text-mineral/90">Reading the record…</div>
                    )}
                    {tools.length ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tools.map((tool) => (
                          <span
                            key={tool.name}
                            className="inline-flex items-center gap-1 border border-line/50 px-1.5 py-0.5 text-[9px] text-muted/70"
                          >
                            {tool.status === "done" ? <Check size={9} className="text-healthy" /> : <Loader2 size={9} className="animate-spin" />}
                            {tool.name}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    {sources.length ? (
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {sources.map((source) => (
                          <span key={`${source.type}-${source.id}`} className="text-[9.5px] text-muted/60">
                            {source.label}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div className="border-t border-line/60 p-2.5">
            {!providerConfigured ? (
              <div className="mb-2">
                <InlineStatus tone="info">
                  No model provider is configured. Answers are assembled by the deterministic local summariser from
                  tool output, and are marked as such. Nothing is sent anywhere.
                </InlineStatus>
              </div>
            ) : null}
            {error ? (
              <div className="mb-2">
                <InlineStatus tone="critical">{error}</InlineStatus>
              </div>
            ) : null}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                send(input);
              }}
              className="flex items-end gap-2"
            >
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send(input);
                  }
                }}
                placeholder="Which equipment produced the most high-risk candidates this month?"
                aria-label="Message the Copilot"
                className="min-h-[42px] flex-1 resize-none text-[12px]"
                maxLength={6000}
              />
              {streaming ? (
                <IconButton label="Stop generating" onClick={() => abortRef.current?.abort()} className="h-9 w-9 border border-line">
                  <Square size={12} />
                </IconButton>
              ) : (
                <Button type="submit" variant="primary" className="h-9" disabled={!input.trim()}>
                  <ArrowUp size={13} /> Send
                </Button>
              )}
            </form>
            <p className="mt-1 text-[9.5px] text-muted/50">
              Enter to send · Shift + Enter for a new line. Answers can be wrong; verify against the linked record.
            </p>
          </div>
        </Panel>

        <div className="hidden flex-col gap-3 xl:flex">
          <Panel title="Grounding" subtitle={`Mode: ${mode === "provider" ? "model provider" : "local summariser"}`}>
            <p className="text-[11px] leading-relaxed text-muted">
              {suggestions.data?.notice ??
                "The assistant has no access to plant systems, files outside the media store, or machinery controls."}
            </p>
            <div className="mt-2 space-y-1 border-t border-line/50 pt-2 text-[10.5px] text-muted">
              <div className="flex items-center gap-1.5">
                <ShieldCheck size={11} className="text-healthy" /> Read-only tools
              </div>
              <div className="flex items-center gap-1.5">
                <Database size={11} className="text-info" /> Records scoped to this deployment
              </div>
            </div>
          </Panel>
          <Panel title="Tools available">
            <ul className="space-y-1 text-[10.5px] text-muted">
              {[
                "get_equipment_summary",
                "get_detection_summary",
                "get_risk_distribution",
                "list_incidents",
                "get_cpis_breakdown",
                "get_downtime_summary",
                "get_evaluation_metrics",
                "calculate_scenario",
                "get_system_health",
                "get_data_provenance",
              ].map((tool) => (
                <li key={tool} className="flex items-center gap-1.5">
                  <Wrench size={9} className="text-muted/40" /> <span className="mono text-[10px]">{tool}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-line/50 pt-2 text-[9.5px] leading-snug text-muted/50">
              Arguments are validated against the schema before a tool runs. Unknown fields are rejected.
            </p>
          </Panel>
          <Panel title="Prompt guidance">
            <ul className="space-y-1 text-[10.5px] leading-relaxed text-muted">
              <li>· Name the equipment, period or incident code.</li>
              <li>· Ask for the record, not a prediction.</li>
              <li>· Treat demo records as demonstration only.</li>
            </ul>
          </Panel>
        </div>
      </div>

      {!conversations.isLoading && !conversations.data?.conversations.length ? (
        <div className="mt-3">
          <Panel title="Start a conversation">
            <div className="flex flex-wrap gap-1.5">
              {(suggestions.data?.suggestions ?? []).map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => send(suggestion)}
                  className="border border-line/60 px-2.5 py-1.5 text-[11px] text-muted hover:border-copper/40 hover:text-mineral"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            {suggestions.isLoading ? <Skeleton className="mt-2 h-4 w-32" /> : null}
          </Panel>
        </div>
      ) : null}
    </div>
  );
}
