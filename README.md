# Sổ Điểm — web tính điểm trò chơi

App ghi điểm cho các trò chơi nhiều người (tiến lên, phỏm, mạt chược, bài cào…).
Trọng tài lập ván, thêm người chơi, nhập điểm từng vòng; app tự cộng tổng, xếp
hạng, quy đổi tiền, và chặn sai sót bằng ràng buộc **tổng điểm mỗi vòng = 0**.

Thiết kế cho **browser điện thoại**: cài được về màn hình chính và **chạy được
khi không có mạng**.

---

## Dùng thử nhanh

```bash
npm install
npm run dev
```

Mở `http://localhost:5173`. Trong Chrome, bật chế độ xem điện thoại (F12 →
Toggle device toolbar) để thấy đúng giao diện thật.

## Deploy

Service worker — thứ làm app chạy offline và cài được về màn hình chính — chỉ
hoạt động trên **HTTPS** hoặc `localhost`. Mở `http://192.168.x.x:5173` từ điện
thoại trong cùng mạng wifi sẽ xem được app nhưng **không cài được**, vì địa chỉ
IP qua HTTP không phải secure context. Nên muốn thử trên điện thoại thật thì phải
deploy.

### Vercel

Project đã có `vercel.json` (framework Vite, output `dist`, cùng các header
cache cho service worker). Sau khi đăng nhập một lần:

```bash
npx vercel login
npm run deploy          # vercel deploy --prod
```

Vercel sẽ build trên máy của họ và dùng `vercel.json`.

**Nếu bạn ở Windows và lệnh trên báo `spawn cmd.exe ENOENT`**, dùng đường build
tại máy rồi đẩy bản đã build lên:

```bash
npm run deploy:prebuilt
```

Lệnh này build bằng npm, dồn kết quả vào `.vercel/output` theo Build Output API,
rồi gọi `vercel deploy --prebuilt`. Lưu ý: ở chế độ `--prebuilt`, Vercel **không**
đọc `vercel.json` — header được khai trong `scripts/stage-prebuilt.mjs`, nên khi
sửa header thì phải sửa cả hai chỗ.

Chưa có tài khoản cũng deploy thử được: `npx vercel deploy --prebuilt --temporary`
tạo một bản tạm sống khoảng một giờ, kèm link để claim về tài khoản của bạn.

### Các hosting tĩnh khác

`npm run build` rồi tải thư mục `dist/` lên:

- **Cloudflare Pages** — kéo thả `dist` vào trang Create project
- **Netlify** — kéo thả `dist` vào netlify.com/drop
- **GitHub Pages** — đẩy `dist` lên nhánh `gh-pages`

App được build với `base: './'` và dùng hash route (`/#/game/...`), nên chạy được
cả khi đặt trong thư mục con và không cần cấu hình rewrite phía server.

### Kiểm tra bản deploy

```bash
npm run verify:deploy -- https://dia-chi-cua-ban
```

Script mở URL thật bằng Chromium giả lập điện thoại và xác nhận: manifest hợp lệ,
icon đầy đủ, service worker nắm quyền, app mở lại được sau khi **ngắt mạng**, và
ghi được một ván khi offline.

### Cài về màn hình chính điện thoại

Mở link HTTPS trên điện thoại, rồi:

- **Android/Chrome**: menu ⋮ → “Thêm vào Màn hình chính”
- **iPhone/Safari**: nút Chia sẻ → “Thêm vào MH chính”

Sau khi cài, bật chế độ máy bay và mở app từ màn hình chính — nó vẫn chạy đầy đủ.

---

## Dữ liệu của bạn nằm ở đâu

**Toàn bộ dữ liệu nằm trong bộ nhớ trình duyệt trên chính thiết bị đó
(IndexedDB). Không có server nào.**

Hệ quả cần biết rõ:

| | |
|---|---|
| ✅ | Chạy được khi không có mạng, không cần đăng ký gì |
| ✅ | Không ai khác đọc được dữ liệu ván chơi của bạn |
| ⚠️ | **Không đồng bộ giữa các thiết bị** |
| ⚠️ | Xoá dữ liệu trình duyệt, hoặc đổi điện thoại, là **mất hết** |

Cách duy nhất để giữ bản sao hoặc chuyển sang máy khác: **Tài khoản & dữ liệu →
Xuất ra file**, rồi nhập lại file đó ở máy mới. Nên xuất định kỳ nếu bạn giữ
lịch sử nhiều ván.

### Về đăng nhập

Đăng nhập Google là **tuỳ chọn** — mọi tính năng đều dùng được ở chế độ khách.

Nói thẳng về việc nó làm và không làm: vì app không có backend, **không có
server nào xác thực** và đăng nhập **không bảo vệ dữ liệu, cũng không chống
spam** được. Ai mở devtools cũng đổi được vùng dữ liệu đang xem. Giá trị thật
của nó là:

- Hiện tên và ảnh để biết đang dùng vùng dữ liệu nào
- **Chia dữ liệu theo tài khoản** khi nhiều người dùng chung một chiếc điện thoại

Đăng xuất không xoá ván nào — dữ liệu vẫn nằm đó, đăng nhập lại là thấy lại.

---

## Bật đăng nhập Google

Bỏ qua phần này nếu bạn không cần đăng nhập: app chạy bình thường mà không cần
cấu hình gì, chỉ là nút đăng nhập không hiện ra.

1. Vào [Google Cloud Console](https://console.cloud.google.com/) → tạo một
   project mới (hoặc chọn project có sẵn).
2. **APIs & Services → OAuth consent screen**: chọn kiểu *External*, điền tên
   app và email liên hệ. Để ở chế độ *Testing* là đủ nếu chỉ bạn và vài người
   dùng; khi đó thêm các email đó vào mục *Test users*.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**
   - **Authorized JavaScript origins**: thêm chính xác từng origin sẽ mở app:
     - `http://localhost:5173` (khi chạy `npm run dev`)
     - `https://ten-cua-ban.pages.dev` (địa chỉ sau khi deploy)

     Lưu ý: chỉ ghi phần scheme + host + port, **không** có đường dẫn phía sau
     và không có dấu `/` ở cuối.
   - *Authorized redirect URIs* để trống — Google Identity Services không dùng
     redirect.
4. Copy **Client ID** (dạng `123456-abc.apps.googleusercontent.com`) vào file
   `.env` ở gốc project:

   ```
   VITE_GOOGLE_CLIENT_ID=123456-abc.apps.googleusercontent.com
   ```

   Có sẵn `.env.example` để copy. File `.env` **không** được commit.
5. Chạy lại `npm run dev` (biến môi trường được đọc lúc build, không đọc lúc chạy).

Nếu nút đăng nhập hiện lỗi, nguyên nhân hầu như luôn là origin trong bước 3
không khớp *chính xác* với địa chỉ đang mở app.

---

## Luật tính điểm

- **Điểm khởi đầu** nhập riêng cho từng người, có thể âm. Tổng của một người =
  điểm khởi đầu + điểm các vòng họ tham gia.
- **Điểm mỗi vòng** là số nguyên, âm hoặc dương. Bàn phím số của điện thoại không
  có dấu trừ, nên dùng nút `±` để đổi dấu.
- **Nút `−` / `+`** dưới mỗi người chơi tăng giảm điểm theo **bước chọn khi lập
  ván** (1, 5, 10 hoặc 25 — mặc định 1). Bấm ở ô đang trống là có điểm ngay, nên
  ghi được cả vòng mà không cần mở bàn phím. Nút hiện luôn con số bước để không
  phải mở lại cài đặt kiểm tra. Ván lưu từ trước khi có tuỳ chọn này nhận bước 1.
- **Ô trống khác số 0**: ô trống nghĩa là người đó không chơi vòng này (bảng hiện
  “—”, không tính vào tổng); số 0 nghĩa là có chơi và hoà.
- **Chế độ tổng = 0** (bật/tắt khi lập ván): khi bật, app hiện số còn thiếu ngay
  lúc nhập và không cho lưu nếu tổng chưa về 0. Nút “Dồn … cho …” đặt phần còn
  lại vào một người để không phải cộng nhẩm. Ràng buộc chỉ tính trên những người
  thực sự có điểm trong vòng đó.
- **Sửa / xoá vòng**: bấm vào một hàng trong bảng chi tiết. Tổng được tính lại từ
  dữ liệu gốc nên không bao giờ lệch; xoá vòng thì các vòng sau được đánh lại số.
  Có “Hoàn tác” trong 10 giây sau khi xoá.
- **Thêm người giữa ván**: người mới tham gia từ vòng *sắp* nhập. Các vòng đã qua
  không tính cho họ và không bị phá ràng buộc tổng = 0.
- **Cho rời ván**: người đó không xuất hiện ở vòng mới nhưng vẫn giữ nguyên điểm
  và vị trí trong bảng. Có thể cho chơi lại.
- **Chế độ xếp hạng** chọn khi lập ván: **điểm cao xếp trước** (mặc định) hoặc
  **điểm thấp xếp trước**. Bảng tổng kết tự sắp xếp lại sau mỗi vòng; người bằng
  điểm vẫn đồng hạng. Thứ tự cột ở bảng chi tiết luôn giữ nguyên để không bị
  nhảy vị trí khi đang đối chiếu.
- **Quy đổi tiền** (tuỳ chọn): đặt số tiền cho 1 điểm, bảng điểm hiện thêm số
  tiền tương ứng.
- **Kết thúc ván**: chuyển ván sang chỉ đọc. Mở lại được bất cứ lúc nào.

---

## Cấu trúc mã nguồn

```
src/
├─ domain/     Luật chơi thuần — không biết gì về Vue hay IndexedDB
│  ├─ types.ts     Game, Player, Round, RoundDraft
│  ├─ scoring.ts   computeStandings, roundSum, remainingToZero, validateRound
│  ├─ gameOps.ts   Lập ván, thêm/sửa/xoá vòng, thêm người chơi
│  ├─ schema.ts    Kiểm dữ liệu ở biên (zod)
│  ├─ money.ts     Định dạng số và tiền theo vi-VN
│  └─ report.ts    Bảng điểm dạng văn bản để gửi Zalo
├─ infra/      Lưu trữ và tích hợp ngoài
│  ├─ db.ts        Dexie / IndexedDB
│  ├─ gameRepo.ts  Đọc/ghi ván chơi
│  ├─ draftRepo.ts Lưu tạm vòng đang nhập dở
│  ├─ backup.ts    Xuất/nhập file JSON
│  ├─ googleAuth.ts
│  └─ share.ts
├─ stores/     Pinia: authStore, gamesStore, activeGameStore
├─ views/      Mỗi màn hình một file
└─ components/ Phần giao diện dùng lại
```

Hai quyết định định hình toàn bộ mã nguồn:

**Tổng điểm không bao giờ được lưu.** Chỉ điểm khởi đầu và điểm từng vòng được
ghi xuống đĩa; mọi con số khác được tính lại từ đó. Nhờ vậy sửa hay xoá một vòng
không thể làm tổng bị lệch, vì không có bản sao nào để đồng bộ sai.

**Tầng `domain/` là hàm thuần.** Không chạm DOM, không chạm IndexedDB, không đọc
đồng hồ hệ thống (thời điểm được truyền vào). Vì vậy luật chơi được kiểm bằng
test nhanh, kể cả property-based test cho bất biến “mọi vòng cân nhau thì tổng
điểm toàn ván luôn bằng tổng điểm khởi đầu”.

---

## Lệnh

| Lệnh | Việc |
|---|---|
| `npm run dev` | Chạy dev server |
| `npm run build` | Kiểm kiểu + build vào `dist/` |
| `npm run typecheck` | Chỉ kiểm kiểu |
| `npm test` | Test đơn vị và component (Vitest) |
| `npm run test:watch` | Test ở chế độ theo dõi |
| `npm run test:e2e` | Test đầu-cuối trên bản build thật (Playwright) |
| `npm run preview` | Phục vụ bản build để xem thử |
| `npm run icons` | Sinh lại icon PWA từ `public/favicon.svg` |
| `npm run deploy` | Deploy lên Vercel (Vercel tự build) |
| `npm run deploy:prebuilt` | Build tại máy rồi deploy — dùng khi lệnh trên lỗi trên Windows |
| `npm run verify:deploy -- <url>` | Kiểm tra bản deploy thật, gồm cả khả năng chạy offline |

Test đầu-cuối cần cài browser một lần: `npx playwright install chromium`.

## Công nghệ

Vue 3 + TypeScript + Vite · Tailwind CSS · Pinia · Dexie (IndexedDB) · Zod ·
vite-plugin-pwa (Workbox) · Vitest + Playwright
