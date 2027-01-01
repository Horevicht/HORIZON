// HORIZON: upstream base — freellmapi.co (Tashfeen Ahmed, https://github.com/tashfeenahmed/freellmapi),
// código herdado sob licença MIT — veja app/LICENSE e app/NOTICE.
// Modificações do HORIZON (Horevicht) sobre este arquivo: PolyForm Noncommercial 1.0.0.
import type { ChatCompletionResponse, ChatCompletionChunk } from '@freellmapi/shared/types.js';
import { BaseProvider } from './base.js';

export class StackbiltProvider extends BaseProvider {
  readonly platform = 'stackbilt';
  readonly name = 'Stackbilt img-forge';
  override keyless = true;
  readonly supportsChat = false;
  async validateKey(key: string) { return key === 'no-key'; }
  async chatCompletion(): Promise<ChatCompletionResponse> { throw new Error('Stackbilt only supports images'); }
  // eslint-disable-next-line require-yield
  async *streamChatCompletion(): AsyncGenerator<ChatCompletionChunk> { throw new Error('Stackbilt only supports images'); }
}
