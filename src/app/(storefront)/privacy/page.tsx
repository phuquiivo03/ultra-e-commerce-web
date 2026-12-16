import { ZaloSupportLink } from "@/components/zalo-support-link";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal-document";
import { shopZaloUrl } from "@/lib/server/support-contact";

const title = "Chính sách bảo mật";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description: "Tìm hiểu cách VOLT Store xử lý dữ liệu khi bạn đăng nhập, đặt hàng hoặc gửi yêu cầu tìm linh kiện và cách thực hiện quyền về dữ liệu cá nhân.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  const zalo = shopZaloUrl();

  return (
    <LegalDocument
      title={title}
      updatedAt="2026-12-16"
      sections={[
        {
          title: "Thông tin chúng tôi thu thập",
          content: (
            <ul>
              <li><strong>Đăng nhập và hồ sơ.</strong> Khi bạn đăng nhập bằng Google, VOLT Store nhận mã định danh tài khoản, email, tên và ảnh đại diện nếu có. Mật khẩu Google được nhập trên trang của Google. Bạn có thể lưu họ tên, số điện thoại và địa chỉ trong hồ sơ.</li>
              <li><strong>Đặt hàng.</strong> Chúng tôi nhận tên, số điện thoại, địa chỉ người nhận, chi tiết đơn hàng và lựa chọn giao hàng, thanh toán. Email và ghi chú là tùy chọn. Nếu đặt hộ, hãy báo cho người nhận về việc dùng thông tin của họ để giao hàng trước khi cung cấp.</li>
              <li><strong>Tìm linh kiện.</strong> Biểu mẫu cần họ tên, số điện thoại dùng Zalo và thông tin đủ để nhận diện linh kiện. Email và ảnh là tùy chọn. Khi bạn gửi biểu mẫu, hệ thống lưu bản nháp để có thể tiếp tục nếu gián đoạn. Dữ liệu có thể gồm từ khóa tìm kiếm, nguồn truy cập biểu mẫu, tên tệp gốc và ảnh tham khảo.</li>
              <li><strong>Khi sử dụng website.</strong> Hệ thống xử lý từ khóa tìm kiếm, dữ liệu phiên và địa chỉ IP để phục vụ tìm kiếm, tra đơn và hạn chế lạm dụng. Nếu đăng nhập, bạn có thể lưu sản phẩm yêu thích.</li>
            </ul>
          ),
        },
        {
          title: "Mục đích sử dụng thông tin",
          content: (
            <p>VOLT Store sử dụng thông tin để xác thực tài khoản, lưu hồ sơ, xử lý và đối soát đơn hàng, giao nhận, gửi thông báo giao dịch và hỗ trợ sau bán hàng. Với yêu cầu tìm linh kiện, chúng tôi dùng mô tả và ảnh để tìm nguồn hàng, tư vấn hoặc báo giá qua Zalo và cập nhật tiến độ. Dữ liệu kỹ thuật hỗ trợ duy trì phiên và hạn chế yêu cầu trùng lặp hoặc lạm dụng.</p>
          ),
        },
        {
          title: "Chia sẻ thông tin với bên thứ ba",
          content: (
            <ul>
              <li><strong>Google và Supabase.</strong> Google xác thực đăng nhập. Supabase xử lý phiên đăng nhập và cung cấp cơ sở dữ liệu, kho lưu ảnh cho cửa hàng.</li>
              <li><strong>Vercel và Resend.</strong> Khi website chạy trên Vercel, nền tảng xử lý yêu cầu truy cập và dữ liệu gửi qua website. Khi gửi thư giao dịch, Resend nhận địa chỉ email và nội dung thư, có thể gồm chi tiết đơn hàng hoặc thông tin giao nhận tùy loại thư.</li>
              <li><strong>Đơn vị giao nhận.</strong> Thông tin cần cho việc giao hàng, như tên, số điện thoại và địa chỉ người nhận, có thể được cung cấp khi bàn giao đơn.</li>
              <li><strong>VietQR, ngân hàng và Zalo.</strong> Khi tạo mã QR, VietQR nhận thông tin tài khoản nhận, số tiền và mã tham chiếu. Ngân hàng xử lý giao dịch chuyển khoản. Zalo xử lý nội dung bạn trao đổi với cửa hàng khi cần hỗ trợ đối soát hoặc tư vấn tìm linh kiện. Hãy ưu tiên gửi mã tham chiếu và số tiền, tránh gửi ảnh sao kê hoặc thông tin tài khoản không cần thiết.</li>
            </ul>
          ),
        },
        {
          title: "Lưu trữ và chuyển dữ liệu ra nước ngoài",
          content: (
            <p>Hồ sơ, đơn hàng và yêu cầu tìm linh kiện được lưu trong cơ sở dữ liệu Supabase. Ảnh tham khảo được lưu trong kho tệp Supabase. Dữ liệu có thể được xử lý, lưu trữ hoặc truy cập từ ngoài Việt Nam khi các dịch vụ như Google, Supabase, Vercel hoặc Resend vận hành tại đó. Địa điểm xử lý phụ thuộc vào dịch vụ và cấu hình triển khai.</p>
          ),
        },
        {
          title: "Thời gian lưu trữ và bảo mật",
          content: (
            <>
              <p>Thời gian lưu phụ thuộc vào loại dữ liệu, mục đích sử dụng và nghĩa vụ pháp lý liên quan. Ví dụ, hồ sơ đơn hàng có thể cần được giữ để đối soát, hỗ trợ sau bán hàng hoặc giải quyết khiếu nại. Bạn có thể tiếp tục gửi bản nháp yêu cầu tìm linh kiện trong vòng 24 giờ kể từ khi hệ thống tạo bản nháp.</p>
              <p>Hệ thống kiểm tra quyền theo tài khoản và vai trò xử lý. Ảnh tham khảo dùng kho tệp riêng và liên kết truy cập có thời hạn. Hãy tránh đưa giấy tờ tùy thân, thông tin tài chính hoặc dữ liệu nhạy cảm không cần thiết vào ảnh hay phần ghi chú.</p>
            </>
          ),
        },
        {
          title: "Cookie và dữ liệu trình duyệt",
          content: (
            <p>Cookie duy trì phiên đăng nhập và phiên khách để hỗ trợ đặt hàng, tra cứu đơn và gửi yêu cầu. Giỏ hàng và danh sách sản phẩm đã xem được lưu trong <span lang="en">localStorage</span> trên trình duyệt. Một số thông tin tạm về thanh toán hoặc lần gửi yêu cầu được lưu trong <span lang="en">sessionStorage</span>. Bạn có thể xóa dữ liệu trang web trong cài đặt trình duyệt. Thao tác này có thể làm mất phiên, giỏ hàng hoặc quyền tra đơn khách trên thiết bị đó.</p>
          ),
        },
        {
          title: "Quyền của người dùng và cách thực hiện",
          content: (
            <>
              <p>Bạn có thể xem và cập nhật địa chỉ, số điện thoại và tên trong <Link href="/account/profile">Hồ sơ</Link>. Theo điều kiện và ngoại lệ của pháp luật, bạn có thể yêu cầu truy cập, chỉnh sửa, cung cấp hoặc xóa dữ liệu, rút lại sự đồng ý, hạn chế hoặc phản đối xử lý. Bạn cũng có thể khiếu nại hoặc yêu cầu biện pháp bảo vệ dữ liệu.</p>
              <p>Khách vãng lai, người nhận hàng và người có dữ liệu trong ảnh cũng có thể gửi yêu cầu qua kênh ở mục 09. Hãy nêu quyền bạn muốn thực hiện, loại dữ liệu và mã đơn hoặc mã yêu cầu nếu có. VOLT Store có thể cần xác minh danh tính trước khi cung cấp hoặc thay đổi dữ liệu.</p>
              <p>Văn bản tham chiếu gồm <a href="https://vanban.chinhphu.vn/?docid=214590&amp;pageid=27160">Luật 91/2025/QH15</a> và <a href="https://vanban.chinhphu.vn/?docid=216387&amp;pageid=27160">Nghị định 356/2025/NĐ-CP</a>.</p>
            </>
          ),
        },
        {
          title: "Thay đổi chính sách",
          content: <p>VOLT Store công bố nội dung sửa đổi và ngày cập nhật mới nhất trên trang này.</p>,
        },
        {
          title: "Thông tin liên hệ",
          content: (
            <p>
              Để hỏi về dữ liệu cá nhân hoặc gửi yêu cầu thực hiện quyền, hãy liên hệ{" "}
              {zalo ? <ZaloSupportLink href={zalo}>VOLT Store qua Zalo</ZaloSupportLink> : "VOLT Store qua kênh hỗ trợ đã dùng để trao đổi về đơn hàng hoặc yêu cầu tìm linh kiện"}.
            </p>
          ),
        },
      ]}
    />
  );
}
