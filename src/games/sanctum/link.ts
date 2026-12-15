import { GAME_WS_URL } from '../../config';
import type { IamClient, Session } from '../../iam/iamClient';
import { createMockLink } from './mockLink';
import type { SanctumLink } from './protocol';
import { connectWsLink } from './wsLink';

/** IAM 계정 ID(UUID)에서 mock용 숫자 플레이어 ID를 만든다. 실제 서버에서는 서버가 정한 숫자 ID를 쓴다. */
export function numericId(uuid: string): string {
  let hash = 0;
  for (const ch of uuid) hash = (hash * 31 + ch.charCodeAt(0)) % 90000;
  return String(1000 + hash);
}

/** 연결 방식. VITE_GAME_WS_URL 이 있으면 go-socket 게이트웨이에 붙고, 없으면 메모리 mock 이다. */
export const usesGateway = GAME_WS_URL !== '';

/** 게이트웨이 주소. 경로만 있으면(/ws) 현재 페이지와 같은 출처의 ws/wss 주소로 바꾼다. */
export function gatewayUrl(base: string, page: Pick<Location, 'protocol' | 'host'> = location): string {
  if (!base.startsWith('/')) return base;
  return `${page.protocol === 'https:' ? 'wss' : 'ws'}://${page.host}${base}`;
}

export async function createSanctumLink(session: Session, iam: Pick<IamClient, 'accessToken'>): Promise<SanctumLink> {
  if (!usesGateway) return createMockLink({ me: numericId(session.user.id) });
  return connectWsLink({ url: gatewayUrl(GAME_WS_URL), token: () => iam.accessToken() });
}
