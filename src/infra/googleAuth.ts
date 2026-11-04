/**
 * Đăng nhập Google ở phía trình duyệt (Google Identity Services).
 *
 * ## Đăng nhập ở đây *không phải* là một lớp bảo mật
 *
 * App không có backend. Không có server nào kiểm chữ ký của ID token, và đoạn mã
 * này cũng không kiểm — nó chỉ đọc phần payload để lấy email và tên. Ai mở
 * devtools cũng đặt được `ownerKey` trong localStorage thành bất cứ giá trị nào
 * và thấy dữ liệu của vùng đó.
 *
 * Nói cách khác: nó dùng để **đặt tên cho người đang dùng và chia dữ liệu trong
 * máy theo tài khoản**, không dùng để bảo vệ gì cả. Dữ liệu vẫn nằm trên chính
 * chiếc điện thoại ấy, nên cũng chẳng có gì ở xa để mà bảo vệ. Nếu sau này có
 * backend thật, việc xác thực token phải làm ở server và module này chỉ còn là
 * nơi lấy token.
 */

/** Danh tính lấy được từ ID token. */
export interface GoogleIdentity {
  email: string;
  name: string | null;
  picture: string | null;
}

/** Lỗi đăng nhập, kèm thông báo tiếng Việt dùng được ngay trên giao diện. */
export class GoogleSignInError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleSignInError';
  }
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const SCRIPT_TIMEOUT_MS = 10_000;

/** Phần API của GIS mà app dùng tới. */
interface GoogleIdentityServices {
  accounts: {
    id: {
      initialize(config: { client_id: string; callback: (response: { credential: string }) => void }): void;
      renderButton(
        parent: HTMLElement,
        options: {
          type?: 'standard' | 'icon';
          theme?: 'outline' | 'filled_blue' | 'filled_black';
          size?: 'small' | 'medium' | 'large';
          text?: 'signin_with' | 'signup_with' | 'continue_with';
          shape?: 'rectangular' | 'pill';
          logo_alignment?: 'left' | 'center';
          locale?: string;
          width?: number;
        },
      ): void;
      disableAutoSelect(): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentityServices;
  }
}

/**
 * Client ID lấy từ biến môi trường lúc build.
 *
 * Để trống là hợp lệ: app chạy bình thường, chỉ không hiện nút đăng nhập. Nhờ
 * vậy ai clone repo về cũng dùng được ngay mà không phải lập dự án trên Google
 * Cloud trước.
 */
export function googleClientId(): string {
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();
}

export function isGoogleSignInConfigured(): boolean {
  return googleClientId().length > 0;
}

let scriptPromise: Promise<void> | null = null;

/**
 * Nạp thư viện GIS, chỉ một lần.
 *
 * Có hẹn giờ vì khi mất mạng, thẻ `<script>` tới một tên miền không giải được có
 * thể treo rất lâu trước khi báo lỗi, và trong lúc đó nút đăng nhập sẽ đứng ở
 * trạng thái "đang tải" mà không ai biết vì sao.
 */
function loadGisScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;

    const timer = setTimeout(() => {
      cleanup();
      // Cho phép thử lại sau khi có mạng.
      scriptPromise = null;
      reject(new GoogleSignInError('Không tải được Google Sign-In. Hãy kiểm tra kết nối mạng.'));
    }, SCRIPT_TIMEOUT_MS);

    function cleanup() {
      clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
    }

    script.onload = () => {
      cleanup();
      if (window.google?.accounts?.id) resolve();
      else reject(new GoogleSignInError('Google Sign-In tải xong nhưng không dùng được.'));
    };

    script.onerror = () => {
      cleanup();
      scriptPromise = null;
      reject(new GoogleSignInError('Không tải được Google Sign-In. Hãy kiểm tra kết nối mạng.'));
    };

    document.head.append(script);
  });

  return scriptPromise;
}

/** Giải base64url có dấu, trả về chuỗi UTF-8 đúng (tên người Việt có dấu). */
function decodeBase64Url(segment: string): string {
  const base64 = segment.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);
  return new TextDecoder().decode(bytes);
}

/**
 * Đọc email/tên/ảnh từ ID token.
 *
 * **Không kiểm chữ ký** — xem ghi chú đầu file. Hàm này coi token là dữ liệu
 * hiển thị, không phải bằng chứng.
 */
export function readIdentityFromIdToken(idToken: string): GoogleIdentity {
  const payloadSegment = idToken.split('.')[1];
  if (!payloadSegment) {
    throw new GoogleSignInError('Google trả về dữ liệu đăng nhập không đọc được.');
  }

  let payload: unknown;
  try {
    payload = JSON.parse(decodeBase64Url(payloadSegment));
  } catch {
    throw new GoogleSignInError('Google trả về dữ liệu đăng nhập không đọc được.');
  }

  if (typeof payload !== 'object' || payload === null) {
    throw new GoogleSignInError('Google trả về dữ liệu đăng nhập không đọc được.');
  }

  const claims = payload as Record<string, unknown>;
  const email = typeof claims.email === 'string' ? claims.email : '';
  if (email.length === 0) {
    throw new GoogleSignInError('Tài khoản Google này không chia sẻ địa chỉ email.');
  }

  return {
    email,
    name: typeof claims.name === 'string' ? claims.name : null,
    picture: typeof claims.picture === 'string' ? claims.picture : null,
  };
}

/**
 * Vẽ nút đăng nhập chính thức của Google vào một phần tử.
 *
 * Dùng nút do Google vẽ chứ không tự làm nút: điều khoản của họ yêu cầu vậy, và
 * nút của họ xử lý sẵn các trường hợp như đã đăng nhập nhiều tài khoản.
 *
 * @throws {GoogleSignInError} khi chưa cấu hình Client ID hoặc không tải được thư viện
 */
export async function mountGoogleButton(
  container: HTMLElement,
  onIdentity: (identity: GoogleIdentity) => void,
  onError: (message: string) => void,
): Promise<void> {
  const clientId = googleClientId();
  if (clientId.length === 0) {
    throw new GoogleSignInError('Chưa cấu hình Google Client ID cho bản build này.');
  }

  await loadGisScript();

  const gis = window.google;
  if (!gis) throw new GoogleSignInError('Google Sign-In không dùng được.');

  gis.accounts.id.initialize({
    client_id: clientId,
    callback: (response) => {
      try {
        onIdentity(readIdentityFromIdToken(response.credential));
      } catch (error) {
        onError(
          error instanceof GoogleSignInError ? error.message : 'Đăng nhập không thành công.',
        );
      }
    },
  });

  // Không tự chọn tài khoản: đây là thiết bị có thể dùng chung, và việc app tự
  // đăng nhập vào tài khoản của người mở trước là chuyện không ai muốn.
  gis.accounts.id.disableAutoSelect();

  gis.accounts.id.renderButton(container, {
    type: 'standard',
    theme: 'filled_blue',
    size: 'large',
    text: 'signin_with',
    shape: 'pill',
    logo_alignment: 'center',
    locale: 'vi',
  });
}
