import { textChunks, toolInputChunks } from './build';
import type { Fixture } from './types';

// A tool call that fails, and the model says so in a second step. The error belongs to the
// tool, not to the reply: the reply itself finishes normally. The card shows the call failed, open,
// with its error (ToolCallCard: T3.1).
const before = 'Let me check the latest deployment.';
const after =
  "I couldn't reach the status service, so I can't confirm that the deployment is healthy. Try again in a minute, or open the dashboard.";
const call = { toolCallId: 'call-status-1', toolName: 'getDeploymentStatus' };

export const enToolError: Fixture = {
  id: 'en-tool-error',
  locale: 'en',
  title: 'English · a tool call that fails',
  prompt: 'Is the latest deployment healthy?',
  reply: [before, after].join('\n\n'),
  chunks: [
    { type: 'start', messageId: 'msg-en-tool-error' },
    { type: 'start-step' },
    ...textChunks('text-1', before),
    ...toolInputChunks({ ...call, input: { environment: 'production' } }),
    { type: 'tool-output-error', toolCallId: call.toolCallId, errorText: 'Status service timed out after 10 s' },
    { type: 'finish-step' },
    { type: 'start-step' },
    ...textChunks('text-2', after),
    { type: 'finish-step' },
    { type: 'finish' },
  ],
};
