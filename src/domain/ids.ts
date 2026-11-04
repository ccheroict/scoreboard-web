/**
 * Sinh mã nhận dạng cho ván, người chơi và vòng.
 *
 * `crypto.randomUUID` chỉ tồn tại trong secure context, nên nó *không* có khi
 * mở app qua `http://192.168.x.x:5173` để thử trên điện thoại trong cùng mạng
 * LAN — đúng tình huống hay dùng lúc phát triển. Vì vậy phải có đường lùi, nếu
 * không app sẽ chết ngay ở bước tạo ván với lỗi "randomUUID is not a function".
 */

const HEX = '0123456789abcdef';

function randomHex(length: number): string {
  const bytes = new Uint8Array(length);
  const webCrypto = globalThis.crypto;

  if (webCrypto && typeof webCrypto.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes);
  } else {
    // Đường lùi cuối cùng. Mã ở đây chỉ cần không trùng nhau trong phạm vi một
    // thiết bị, không dùng cho mục đích bảo mật nào, nên Math.random là đủ.
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  let out = '';
  for (const byte of bytes) {
    out += HEX[byte >> 4]! + HEX[byte & 0x0f]!;
  }
  return out;
}

export function newId(): string {
  const webCrypto = globalThis.crypto;
  if (webCrypto && typeof webCrypto.randomUUID === 'function') {
    return webCrypto.randomUUID();
  }
  return randomHex(16);
}
