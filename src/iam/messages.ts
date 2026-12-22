import { IamError } from './iamClient';

const MESSAGES: Record<string, string> = {
  invalid_request: '입력값을 확인하세요. 비밀번호는 10~72자입니다.',
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않습니다.',
  email_not_verified: '이메일 인증이 필요합니다. 메일의 링크를 열어 주세요.',
  invalid_token: '링크가 올바르지 않거나 만료되었습니다.',
  account_locked: '로그인 실패가 반복되어 잠시 잠겼습니다. 나중에 다시 시도하세요.',
  email_already_registered: '이미 가입된 이메일입니다.',
  forbidden: '이 작업을 할 권한이 없습니다.',
  password_required: '계정이 없는 이메일이라 비밀번호(10~72자)가 필요합니다.',
  password_not_allowed: '이미 계정이 있어 비밀번호를 지정할 수 없습니다.',
  member_already_exists: '이미 조직의 구성원입니다.',
  organization_not_active: '활성 상태가 아닌 조직입니다.',
  role_already_exists: '같은 코드의 역할이 이미 있습니다.',
  service_not_contracted: '계약한 플랜에 포함되지 않은 서비스입니다.',
  unknown_service: '존재하지 않거나 비활성인 서비스입니다.',
  internal_service: '내부 서비스는 사용할 수 없습니다.',
  plan_already_contracted: '기간 제한 없이 계약된 플랜이라 기간을 늘릴 수 없습니다. 좌석 수를 변경하세요.',
  plan_retired: '판매가 종료된 플랜입니다.',
  plan_not_found: '플랜을 찾을 수 없습니다.',
  seat_count_exceeds_plan_limit: '플랜이 허용하는 좌석 수를 넘었습니다.',
  seats_in_use: '사용 중인 좌석 수보다 줄일 수 없습니다.',
  no_seats_available: '남은 좌석이 없습니다.',
  member_already_has_seat: '이미 다른 플랜의 좌석을 쓰고 있습니다.',
  service_already_exists: '이미 있는 서비스 코드입니다.',
  plan_already_exists: '이미 있는 플랜 코드입니다.',
  last_iam_admin: 'IAM 관리자가 한 명도 남지 않게 되는 변경은 할 수 없습니다.',
  protected_service: '이 서비스는 비활성화할 수 없습니다.',
  invalid_quota: '1시간 쿼터는 1일 쿼터보다 클 수 없습니다.',
  feature_not_found: '등록되지 않은 기능입니다.',
  sub_plan_not_found: '이 플랜은 선택한 기간으로 판매하지 않습니다.',
  purchase_request_pending: '같은 플랜의 구매 요청이 이미 승인을 기다리고 있습니다.',
  request_not_pending: '이미 처리되었거나 취소된 요청입니다.',
  purchase_request_not_found: '구매 요청을 찾을 수 없습니다.',
  system_organization: '운영 조직은 플랜을 구매할 수 없습니다.',
  invitation_already_accepted: '이미 수락된 초대입니다.',
};

export function messageOf(error: unknown): string {
  if (error instanceof IamError) return MESSAGES[error.code] ?? `요청에 실패했습니다 (${error.code})`;
  return '서버에 연결할 수 없습니다.';
}
