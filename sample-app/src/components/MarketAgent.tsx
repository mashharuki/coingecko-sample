import { useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { LoaderCircle, Send, Square } from "lucide-react";
import { streamAgent, type AgentEvent, type AgentRequest } from "../api";
import { useTranslation } from "../i18n";

type Activity = {
  callId: string;
  name: string;
  detail: string;
  resultPath?: string;
  error?: string;
};

type Message = {
  role: "user" | "assistant";
  content: string;
  activities: Activity[];
  status?: string;
};

const modelDefaults: Record<AgentRequest["provider"], string> = {
  openai: "gpt-4o-mini",
  openrouter: "openai/gpt-4o-mini",
  anthropic: "claude-haiku-5-5",
  gemini: "gemini-4-hydrogen",
};

function isProvider(value: string): value is AgentRequest["provider"] {
  return ["openai", "openrouter", "anthropic", "gemini"].includes(value);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export function MarketAgent() {
  const { t } = useTranslation();
  const [provider, setProvider] = useState<AgentRequest["provider"]>("openai");
  const [model, setModel] = useState(modelDefaults.openai);
  const [apiKey, setApiKey] = useState("");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [sending, setSending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages]);

  function updateLastAssistant(update: (message: Message) => Message) {
    setMessages((current) => {
      const lastIndex = current.findLastIndex(
        (message) => message.role === "assistant",
      );
      if (lastIndex < 0) {
        return current;
      }
      const next = [...current];
      next[lastIndex] = update(next[lastIndex]);
      return next;
    });
  }

  function receiveEvent(event: AgentEvent) {
    switch (event.type) {
      case "thinking":
        updateLastAssistant((message) => ({
          ...message,
          status: event.message,
        }));
        break;
      case "tool-start":
        updateLastAssistant((message) => ({
          ...message,
          status: undefined,
          activities: [
            ...message.activities.filter(
              (item) => item.callId !== event.callId,
            ),
            { callId: event.callId, name: event.name, detail: event.detail },
          ],
        }));
        break;
      case "tool-done":
        updateLastAssistant((message) => ({
          ...message,
          activities: message.activities.map((item) =>
            item.callId === event.callId
              ? { ...item, resultPath: event.resultPath }
              : item,
          ),
        }));
        break;
      case "tool-error":
        updateLastAssistant((message) => ({
          ...message,
          activities: message.activities.map((item) =>
            item.callId === event.callId
              ? { ...item, error: event.message }
              : item,
          ),
        }));
        break;
      case "token":
        updateLastAssistant((message) => ({
          ...message,
          content: message.content + event.text,
          status: undefined,
        }));
        break;
      case "done":
        updateLastAssistant((message) => ({ ...message, status: undefined }));
        break;
      case "error":
        updateLastAssistant((message) => ({
          ...message,
          content: message.content
            ? `${message.content}\n\n${event.message}`
            : event.message,
          status: undefined,
        }));
        break;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || !apiKey.trim() || sending) {
      return;
    }
    setQuestion("");
    setMessages((current) => [
      ...current,
      { role: "user", content: text, activities: [] },
      {
        role: "assistant",
        content: "",
        activities: [],
        status: t("agent.thinking"),
      },
    ]);
    setSending(true);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamAgent(
        { provider, apiKey, model, question: text },
        receiveEvent,
        controller.signal,
      );
    } catch (error) {
      if (!isAbortError(error)) {
        receiveEvent({
          type: "error",
          message:
            error instanceof Error ? error.message : t("agent.requestFailed"),
        });
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }
  }

  function cancel() {
    abortRef.current?.abort();
  }

  function changeProvider(nextProvider: AgentRequest["provider"]) {
    setProvider(nextProvider);
    setModel(modelDefaults[nextProvider]);
  }

  return (
    <div className="agent-layout">
      <section className="agent-chat">
        <div className="conversation" ref={scrollRef} aria-live="polite">
          {messages.length === 0 && (
            <p className="agent-intro">{t("agent.intro")}</p>
          )}
          {messages.map((message, index) => (
            <article
              className={`message message-${message.role}`}
              key={`${index}-${message.role}`}
            >
              {message.role === "assistant" &&
                message.activities.length > 0 && (
                  <ul className="activity-list">
                    {message.activities.map((activity) => (
                      <li key={activity.callId} className="activity-item">
                        {activity.error ? (
                          <span
                            className="activity-error"
                            aria-label={t("common.failed")}
                          >
                            ×
                          </span>
                        ) : activity.resultPath ? (
                          <span
                            className="activity-check"
                            aria-label={t("common.complete")}
                          >
                            ✓
                          </span>
                        ) : (
                          <LoaderCircle
                            className="activity-spinner"
                            size={15}
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {activity.detail}
                          {activity.error && ` · ${activity.error}`}
                        </span>
                        {activity.resultPath && (
                          <code title={activity.resultPath}>
                            {activity.callId} ·{" "}
                            {activity.resultPath.split("/").at(-1)}
                          </code>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              {message.status && (
                <p className="thinking-state">
                  <LoaderCircle
                    className="activity-spinner"
                    size={15}
                    aria-hidden="true"
                  />
                  {message.status}
                </p>
              )}
              {message.role === "assistant" ? (
                <div className="markdown-body">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {message.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p>{message.content}</p>
              )}
            </article>
          ))}
        </div>
        <form className="agent-composer" onSubmit={submit}>
          <label className="visually-hidden" htmlFor="agent-question">
            {t("agent.question")}
          </label>
          <textarea
            id="agent-question"
            value={question}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            placeholder={t("agent.questionPlaceholder")}
            rows={2}
            disabled={sending}
          />
          {sending ? (
            <button
              className="icon-button"
              type="button"
              onClick={cancel}
              aria-label={t("agent.stopResponse")}
            >
              <Square size={17} aria-hidden="true" />
            </button>
          ) : (
            <button
              className="icon-button"
              type="submit"
              aria-label={t("agent.sendQuestion")}
              disabled={!question.trim() || !apiKey.trim()}
            >
              <Send size={17} aria-hidden="true" />
            </button>
          )}
        </form>
      </section>

      <aside className="agent-settings">
        <h2>{t("agent.modelConnection")}</h2>
        <label className="field">
          <span>{t("agent.provider")}</span>
          <select
            value={provider}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (isProvider(value)) {
                changeProvider(value);
              }
            }}
          >
            <option value="openai">OpenAI</option>
            <option value="openrouter">OpenRouter</option>
            <option value="anthropic">Anthropic</option>
            <option value="gemini">{t("agent.googleGemini")}</option>
          </select>
        </label>
        <label className="field">
          <span>{t("agent.modelId")}</span>
          <input
            value={model}
            onChange={(event) => setModel(event.currentTarget.value)}
          />
        </label>
        <label className="field">
          <span>{t("agent.apiKey")}</span>
          <input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.currentTarget.value)}
            placeholder={t("agent.apiKeyPlaceholder")}
          />
        </label>
        <p className="field-help">{t("agent.apiKeyHelp")}</p>
      </aside>
    </div>
  );
}
