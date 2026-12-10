# SpeakMate AI

Ứng dụng luyện hội thoại tiếng Anh B2 chạy trên MacBook. Phiên bản này phục vụ một người học trên máy local.

## Chạy trên macOS

Cần Node.js 22.13+ và [Ollama cho macOS](https://docs.ollama.com/macos). Mở ứng dụng Ollama để bật dịch vụ local, rồi chạy trong thư mục dự án.

```bash
ollama pull qwen2.5:3b
npm ci
npm run dev
```

Để dùng microphone, cài Whisper local một lần. Sau khi cài xong có thể nhận diện tiếng Anh mà không cần dịch vụ nhận diện của Chrome. [whisper.cpp](https://github.com/ggml-org/whisper.cpp#quick-start)

```bash
brew install whisper-cpp
mkdir -p data/models
curl -fL https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin \
  -o data/models/ggml-base.en.bin
```

Mở [http://127.0.0.1:3000](http://127.0.0.1:3000) bằng Chrome. Nếu máy đã có model khác, xem bằng `ollama list` rồi cấu hình, ví dụ `OLLAMA_MODEL=qwen2.5-coder:7b npm run dev`. Có thể sao chép `.env.example` thành `.env.local` để lưu lựa chọn. `OLLAMA_REPORT_MODEL` cho phép chọn model đánh giá riêng. Mặc định báo cáo dùng cùng model với cuộc gọi. Model local không cần API key hoặc chi phí API theo lượt. Tốc độ phụ thuộc model và phần cứng.

1. Chọn nhân vật, chủ đề, chế độ, giọng đọc và tốc độ.
2. Bấm **Start conversation**. Sau câu mở đầu, bấm **Mic** và cấp quyền. Thanh **Mic input** cho biết có tín hiệu. SpeakMate tự chốt lượt sau một khoảng lặng ngắn. Bấm **Done speaking** để chốt ngay khi đang nói. Bấm **Interrupt** để dừng giọng phát và lượt sinh đang chạy, hoặc nhập văn bản bằng ô trả lời.
3. Có thể bật **Camera** để xem hình của mình. **Captions**, **Transcript**, **Replay** và **Pause** dùng ngay trong phiên.
4. Bấm **End call** để xem ngay phiên đã lưu. Báo cáo xuất hiện khi đánh giá hoàn tất. Mở lại phiên từ **History**.

Nếu Ollama gián đoạn, bật lại dịch vụ hoặc cài đúng model rồi chọn **Retry turn**. Transcript đã lưu vẫn đọc được nếu báo cáo gặp lỗi. Báo cáo có thể thử lại từ màn hình kết thúc hoặc History.

## Deploy bản demo lên Render Free

[Mở Blueprint trên Render](https://render.com/deploy?repo=https%3A%2F%2Fgithub.com%2FNamChanIT%2FAPP-H-C-TI-NG-ANH-GIAO-TI-P)

1. Trong Render Dashboard, chọn **New → Blueprint**, kết nối repo GitHub này và chọn nhánh **main**. Render sẽ đọc file `render.yaml`.
2. Nhập `GROQ_API_KEY` cùng `SPEAKMATE_SIGNUP_CODE` trong Dashboard. Tạo key tại [Groq Console](https://console.groq.com/keys) và chọn một mã mời riêng cho nhóm thử. Giữ cả hai giá trị trong Render. Để dùng Groq miễn phí, giữ tài khoản Groq ở gói Free và trong hạn mức của gói. [Hạn mức Groq](https://console.groq.com/docs/rate-limits)
3. Xác nhận Render hiển thị **Free** rồi chọn **Deploy Blueprint** và mở URL HTTPS Render cấp. Kiểm tra `/api/health`, đăng ký bằng mã mời rồi thử một lượt nói.

Blueprint tạo một Node web service **Free** ở Singapore. SQLite nằm trong vùng tạm. Khi chưa bật lưu trữ ngoài, tài khoản, transcript và thẻ ôn trên Render bị xóa khi dịch vụ redeploy, khởi động lại hoặc ngủ. Render Free ngủ sau 15 phút không có truy cập. Lần mở lại đầu tiên có thể mất khoảng một phút. Dữ liệu trên MacBook nằm trong database local riêng. [Giới hạn Render Free](https://render.com/docs/free)

Khi có `GROQ_API_KEY`, Render dùng Groq cho hội thoại, báo cáo và nhận diện giọng nói. Groq nhận âm thanh của lượt nói và văn bản hội thoại để xử lý, còn camera chỉ chạy trong trình duyệt. Có thể cấu hình `GROQ_CHAT_MODEL` và `GROQ_SPEECH_MODEL` trong Dashboard. Bản local mặc định dùng Ollama và Whisper trên máy.

Vì các tài khoản dùng chung hạn mức Groq, mỗi tài khoản có tối đa 60 lượt gọi AI trong 10 phút và 400 lượt mỗi ngày. Lượt gọi gồm nhận diện giọng nói, lượt trả lời và báo cáo. Có thể đổi bằng `SPEAKMATE_AI_PER_10_MIN` và `SPEAKMATE_AI_PER_DAY`. Một email bị khóa đăng nhập 15 phút sau 5 lần sai mật khẩu. Đăng ký tạm dừng một giờ sau 20 lần nhập sai mã mời. Bộ đếm nằm trong bộ nhớ và đặt lại khi dịch vụ khởi động lại.

Render đặt `RENDER_EXTERNAL_URL` tự động. Nếu dùng domain riêng, đặt `SPEAKMATE_PUBLIC_ORIGIN` thành origin HTTPS của domain đó để cookie và kiểm tra origin áp dụng cho đúng địa chỉ.

### Giữ dữ liệu trên Render Free bằng Turso

Turso có gói Free không cần thẻ thanh toán. [Giá Turso](https://turso.tech/pricing)

1. Đăng ký tại [app.turso.tech](https://app.turso.tech), tạo một database và chọn vùng gần Singapore nếu có.
2. Trong trang database, sao chép URL dạng `libsql://<database>-<org>.turso.io` và tạo một auth token có quyền đọc ghi.
3. Tạo khóa mã hóa bằng `openssl rand -hex 32`.
4. Thêm các biến dưới đây trong **Render → Environment** rồi deploy lại.

| Biến | Giá trị |
| --- | --- |
| `SPEAKMATE_TURSO_URL` | URL `libsql://…turso.io` của database |
| `SPEAKMATE_TURSO_TOKEN` | Auth token của database |
| `SPEAKMATE_BACKUP_KEY` | Khóa mã hóa 64 ký tự hex |
| `SPEAKMATE_TURSO_NAME` | Tên bản lưu tùy chọn, mặc định `speakmate` |

App vẫn chạy SQLite trên Render. Sau khi sửa dữ liệu, app mã hóa snapshot bằng AES-256-GCM rồi ghi vào Turso theo từng phần 512 KB. Lúc khởi động, app phục hồi snapshot mới nhất. Turso chỉ thấy dữ liệu đã mã hóa. Khi có `SPEAKMATE_TURSO_URL`, các biến R2 không được dùng. Giới hạn snapshot vẫn là 24 MB.

### Giữ dữ liệu trên Render Free bằng R2

Để bật sao lưu, tạo một bucket Cloudflare R2 riêng tư và cấp một API token Object Read & Write giới hạn trong bucket đó. Thêm các biến dưới đây trong **Render → Environment** rồi deploy lại. Render vẫn dùng web service Free. R2 có hạn mức riêng, hãy kiểm tra mức sử dụng của tài khoản. [Giá R2](https://developers.cloudflare.com/r2/pricing/)

| Biến | Giá trị |
| --- | --- |
| `SPEAKMATE_R2_BUCKET` | Tên bucket đã tạo |
| `SPEAKMATE_R2_ENDPOINT` | Origin S3 API của tài khoản R2, dạng `https://<account-id>.r2.cloudflarestorage.com` |
| `SPEAKMATE_R2_ACCESS_KEY_ID` | Access Key ID của token |
| `SPEAKMATE_R2_SECRET_ACCESS_KEY` | Secret Access Key của token |
| `SPEAKMATE_BACKUP_KEY` | Khóa mã hóa 64 ký tự hex, tạo riêng bằng `openssl rand -hex 32` |
| `SPEAKMATE_R2_OBJECT` | Tên object tùy chọn, mặc định `speakmate.sqlite.enc` |

Bản demo tạo snapshot SQLite mã hóa AES-256-GCM sau khi sửa dữ liệu và phục hồi snapshot lúc khởi động. Dùng một instance và một object riêng cho mỗi dịch vụ. Giữ bản lưu khóa mã hóa riêng để còn giải mã dữ liệu. Tính năng có giới hạn snapshot 24 MB, phù hợp nhóm thử nhỏ. Bản xuất JSON trong **History** chỉ chứa phiên và thẻ của tài khoản hiện tại. Bản xuất dùng để giữ lại dữ liệu đọc được.

### Luyện nói và sửa câu

- Chọn **Microphone** rồi bấm **Check mic** trước cuộc gọi. Tín hiệu kiểm tra chỉ chạy trong trình duyệt. Chọn khoảng chờ 0,8 giây, 1,5 giây hoặc 2,4 giây trước khi mở mic.
- Bật **Review voice transcript before sending** để sửa hoặc bỏ bản nhận diện trước khi gửi AI. Nếu muốn hội thoại nhanh, có thể để tắt.
- Trong báo cáo, **Try it again** ưu tiên câu sửa đầu tiên. Nghe mẫu rồi bấm **Say it aloud**. Kết quả chỉ đối chiếu từ được nhận dạng. Trong Free Talk, AI có thể đưa một thẻ đến hạn vào cuộc gọi mới nếu phù hợp.
- Free Talk dùng 14 tin gần nhất cùng các chi tiết được trích từ phần trước của phiên dài. Việc rút gọn không gọi thêm model.

## Đăng ký và đăng nhập

Mở Studio, chọn **Create account** và nhập email cùng mật khẩu từ 8 ký tự. Email dùng làm định danh local. Sau khi đăng ký, trình duyệt tự đăng nhập. Dùng **Sign out** để thoát tài khoản.

Backend băm mật khẩu bằng scrypt và dùng cookie phiên HttpOnly, SameSite=Strict. Phiên học, báo cáo và thẻ ôn được giới hạn theo tài khoản. Dữ liệu tạo trước khi có tài khoản vẫn nằm trong SQLite dưới hồ sơ local cũ. Tài khoản mới bắt đầu với lịch sử trống. Bản local chưa có xác minh email hoặc đặt lại mật khẩu.

## Ôn từ vựng và câu đã sửa

- Mở **Topic guide** ở Studio để nghe hoặc lưu cụm từ trước khi gọi.
- Trong báo cáo sau phiên, dùng **Listen** để nghe câu sửa và mẫu câu B2. **Save to review** lưu câu sửa hoặc cụm từ có định nghĩa.
- Mở **Review** và tự nhớ đáp án trước khi bấm **Show answer**. **Again** đưa thẻ trở lại sau 10 phút. **Got it** tăng khoảng cách lên 1, 3, 7, 14 và tối đa 30 ngày khi bạn nhớ liên tiếp.

Thẻ và lịch ôn lưu trong SQLite local. Câu sửa lấy từ báo cáo đã lưu và được đọc bằng giọng tổng hợp của trình duyệt.

## Backend chạy riêng

Backend Node.js phục vụ API trên `127.0.0.1:3001`. Sau khi cài Ollama và Whisper theo các bước trên, mở hai terminal trong thư mục dự án.

```bash
# Terminal 1
OLLAMA_MODEL=qwen2.5-coder:7b npm run backend
```

```bash
# Terminal 2
SPEAKMATE_BACKEND_URL=http://127.0.0.1:3001 npm run dev
```

`SPEAKMATE_BACKEND_URL` cũng có thể đặt trong `.env.local`. Khi có biến này, frontend chuyển tiếp API tới backend cùng luồng NDJSON. Khi biến trống, chế độ Next.js tích hợp vẫn dùng được. Dữ liệu dùng cùng file SQLite theo cấu hình `SPEAKMATE_DB`. Giữ một backend xử lý phiên để thao tác **Interrupt** được chuyển tới đúng tiến trình.

| Endpoint | Phương thức | Chức năng |
| --- | --- | --- |
| `/api/health` | GET | Kiểm tra HTTP server |
| `/api/warm` | POST | Nạp sẵn model Ollama |
| `/api/transcribe` | POST | Nhận dạng WAV PCM 16-bit mono 16 kHz bằng Whisper |
| `/api/sessions` | GET, POST | Xem lịch sử hoặc tạo phiên |
| `/api/sessions/:id` | GET | Đọc transcript và báo cáo |
| `/api/sessions/:id/turn` | POST | Hội thoại, hỗ trợ `Accept: application/x-ndjson` |
| `/api/sessions/:id/interrupt` | POST | Dừng một lượt đang sinh |
| `/api/sessions/:id/finish` | POST | Đóng phiên và giữ transcript |
| `/api/sessions/:id/assessment` | POST | Tạo báo cáo bằng Ollama |

```bash
curl -fsS http://127.0.0.1:3001/api/health
```

## Kiến trúc Phase 1

```mermaid
flowchart LR
  Mic[Microphone] --> STT[Browser audio capture and local Whisper]
  STT --> Studio[Next.js React studio]
  Keyboard[Typed reply] --> Studio
  Camera[Camera] --> Preview[Local video preview]
  Studio --> API[Same-origin REST API]
  API <--> DB[(SQLite transcript and reports)]
  API <--> AI[Ollama provider]
  API --> Studio
  Studio --> Speech[Browser speech synthesis]
  Speech --> Avatar[Animated 2D avatar]
```

- **Ứng dụng** dùng Next.js App Router, React, JavaScript và CSS đáp ứng. Luồng REST trả NDJSON từng đoạn để hiện phụ đề và đưa câu hoàn chỉnh vào hàng đợi đọc. Trình duyệt phát hiện khoảng lặng, gửi WAV mono tới backend local để Whisper nhận diện. Việc lưu phiên và đánh giá dùng hai yêu cầu riêng.
- **AI** dùng adapter trong `lib/ai.mjs`, nhận ngữ cảnh tối đa 18 tin nhắn gần nhất cho hội thoại. Báo cáo lấy tối đa 24 tin nhắn gần nhất và kiểm tra trích dẫn đối chiếu transcript.
- **Dữ liệu** dùng SQLite qua Node.js để tránh phải dựng PostgreSQL cho một người học. Schema và dữ liệu khởi tạo ở `lib/001-schema.sql`, `lib/db.mjs` và `lib/catalog.mjs`. File mặc định ở `data/speakmate.sqlite`. Chưa có đăng nhập. Chỉ chạy server ở loopback.
- **Quyền riêng tư**. Camera chỉ mở khi bấm nút, hình ảnh ở trong trình duyệt. Ứng dụng lưu văn bản transcript và phản hồi đánh giá trong SQLite. Whisper xử lý âm thanh trên máy. Tệp WAV tạm bị xóa sau nhận diện. Giọng đọc theo giọng cài sẵn của trình duyệt/hệ điều hành.

## Độ trễ và chuẩn bị triển khai

Studio gửi yêu cầu làm nóng khi mở ở tab đang hiển thị. Ollama giữ model trong bộ nhớ 10 phút sau lần dùng gần nhất. Nếu cấu hình hai model và RAM không đủ để giữ cả hai, Ollama có thể phải nạp lại model khi chuyển giữa gọi và đánh giá. [Ollama FAQ](https://docs.ollama.com/faq#how-can-i-preload-a-model-into-ollama-to-get-faster-response-times)

Xem số đo trong Chrome DevTools sau một phiên. Đơn vị là mili giây và các mục đo chỉ nằm trong trình duyệt.

```js
performance.getEntriesByType('measure')
  .filter(entry => entry.name.startsWith('speakmate:'))
  .map(({ name, duration }) => ({ name, ms: Math.round(duration) }))
```

`request-to-audio` đo từ lúc gửi lượt tới lúc trình duyệt bắt đầu đọc. Với giọng nói, `speech-end-to-audio` đo từ mẫu âm thanh có tiếng cuối cùng theo bộ phát hiện khoảng lặng. Khi triển khai qua proxy, kiểm tra luồng NDJSON được truyền ngay và đo p50/p95 trên hạ tầng đích.

Trong một lượt Chrome thử với Ollama 7B thật, giọng bắt đầu ở 274 ms so với 819 ms để hoàn thành lượt chào và 1.041 ms so với 1.971 ms ở lượt sau. Đây là thời gian từ yêu cầu tới phát giọng, chưa gồm nhận diện microphone. Trong ba mẫu Ollama đã nạp model, trung vị tới câu đầu là 448 ms với Qwen 2.5 3B và 1.106 ms với Qwen 2.5 Coder 7B. Model 7B dùng được nhiều chi tiết hội thoại hơn trong các mẫu này. Lần nạp nguội mất khoảng 4 giây trên máy thử.

Bản Render dùng HTTPS, cookie Secure và mã mời cho nhóm thử. Trước khi mở đăng ký rộng rãi, cần phương án xác minh và khôi phục tài khoản, cùng kiểm thử microphone và tải trên hạ tầng đích.

## Kiểm thử và nghiệm thu

```bash
npm test
npm run build
```

Các bài test kiểm tra cấu hình chủ đề, adapter Ollama, lọc bằng chứng và vòng đời phiên với SQLite thật. Mô hình được thay bằng hàm kiểm thử trong bộ test tự động.

Kiểm thử Chrome headless với nguồn microphone giả lập phát một tệp giọng nói tiếng Anh đã đi qua AudioWorklet, bộ dò khoảng lặng, Whisper local, Ollama thật và bộ đọc giọng của Chrome. Whisper nhận đúng câu thử, AI trả lời đúng chủ đề và bắt đầu phát giọng sau khoảng 2,5 giây tính từ cuối lời nói. Kiểm thử Phase 1 cũng bao gồm báo cáo có dẫn chứng, camera mô phỏng và mở lại transcript sau khi tải lại trang.

Nếu thanh **Mic input** không di chuyển khi nói, kiểm tra microphone đầu vào trong Chrome và **System Settings → Sound → Input**. Kiểm tra thêm quyền Chrome trong **Privacy & Security → Microphone**. Nếu thanh có tín hiệu và trạng thái chuyển sang **Transcribing**, âm thanh đã tới SpeakMate.

| Giai đoạn | Tiêu chí nghiệm thu |
| --- | --- |
| Phase 1 | Chọn nhân vật và chủ đề, mở một phiên trên localhost, nhận câu trả lời có ngữ cảnh, xem phụ đề, bật/tắt camera, kết thúc phiên và mở lại transcript cùng báo cáo. Kiểm tra thêm microphone và giọng phát trên Chrome với quyền thiết bị thật. |
| Phase 2 | Theo dõi khuôn mặt phía client có đồng ý, lip sync theo âm thanh, chế độ nhập vai/tranh luận có kịch bản sâu và bài phát âm có kết quả từ dịch vụ đánh giá âm học. |
| Phase 3 | Tiến độ theo lịch sử thật, đồ thị, chuỗi ngày học, ôn từ và kế hoạch học thích ứng. |
| Phase 4 | Đăng nhập, triển khai cloud, kiểm thử thiết bị di động và giám sát vận hành. |

Màn hình gọi dùng ảnh chân dung có chuyển động môi theo sự kiện phát giọng. Chuyển động môi ước lượng theo nhịp đọc và mốc từ mà trình duyệt cung cấp. Báo cáo đưa điểm 1–5 có dẫn chứng cho ngữ pháp, từ vựng, mạch lạc và tương tác khi đủ dữ liệu. Độ trôi chảy và phát âm cần phân tích âm học. 50 chủ đề có bộ gợi ý được tạo theo mẫu và tài liệu dùng chung theo nhóm. Các chế độ nhập vai, tranh luận, mô phỏng và thử thách dùng hướng dẫn cho mô hình ở mức cơ bản.
