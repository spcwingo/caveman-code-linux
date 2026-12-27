/**
 * Test seams for other packages' tests (the runtime's Settings -> Engines
 * tests): the engine's scripted model, so a side request runs end to end
 * without a network or a paid call. Never imported by production code.
 *
 * @module provider-caveman/testing
 */
import {
  createAssistantMessageEventStream,
  fauxAssistantMessage,
  fauxProvider,
  fauxText,
  fauxToolCall,
  type AssistantMessage,
  type Model,
} from "@earendil-works/pi-ai";
import { builtinModels } from "@earendil-works/pi-ai/providers/all";

/** Priced tests use the public model's actual rates and context window, with no live endpoint. */
export function fauxModel({ priced = false } = {}) {
  if (priced)
    return { ...builtinModels().getModel("anthropic", "claude-haiku-4-5")!, baseUrl: "http://localhost:0" };
  return fauxProvider({ api: "faux", models: [{ id: "faux", contextWindow: 200_000 }] }).getModel();
}

interface Step {
  readonly text?: string;
  readonly toolCalls?: readonly { name: string; args: Parameters<typeof fauxToolCall>[1] }[];
  readonly usage?: Partial<Pick<AssistantMessage["usage"], "input" | "output" | "cacheRead" | "cacheWrite">>;
}

/** Pi's normal faux provider estimates tokens. Usage tests need the exact counts in each step. */
export function scriptedStream(steps: readonly Step[]) {
  let index = 0;
  return (model: Model<string>) => {
    const step = steps[index++];
    if (!step) throw new Error(`No scripted response for call ${index}`);
    const stream = createAssistantMessageEventStream();
    const content = [
      ...(step.text ? [fauxText(step.text)] : []),
      ...(step.toolCalls ?? []).map(({ name, args }) => fauxToolCall(name, args)),
    ];
    const reason = step.toolCalls?.length ? "toolUse" : "stop";
    const message = fauxAssistantMessage(content, { stopReason: reason });
    const { input = 0, output = 0, cacheRead = 0, cacheWrite = 0 } = step.usage ?? {};
    const final = {
      ...message,
      api: model.api,
      provider: model.provider,
      model: model.id,
      usage: { ...message.usage, input, output, cacheRead, cacheWrite, totalTokens: input + output + cacheRead + cacheWrite },
    };
    stream.push({ type: "start", partial: { ...final, content: [] } });
    for (const [contentIndex, block] of content.entries()) {
      if (block.type === "text") {
        stream.push({ type: "text_start", contentIndex, partial: final });
        stream.push({ type: "text_delta", contentIndex, delta: block.text, partial: final });
        stream.push({ type: "text_end", contentIndex, content: block.text, partial: final });
      } else {
        stream.push({ type: "toolcall_start", contentIndex, partial: final });
        stream.push({ type: "toolcall_end", contentIndex, toolCall: block, partial: final });
      }
    }
    stream.push({ type: "done", reason, message: final });
    stream.end(final);
    return stream;
  };
}
/** A model stream to answer from by hand (the runtime's Chief tests route the Chief's calls apart from its chats'). */
export { createAssistantMessageEventStream, type AssistantMessage, type Context as ModelContext } from "@earendil-works/pi-ai";
/** A harness run's checkpoint as the engine writes it (format and digest), for tests that plant a run's files. */
export { writeHarnessCheckpoint } from "./server/harness.ts";
