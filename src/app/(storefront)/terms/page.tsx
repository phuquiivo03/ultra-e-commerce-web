import { ZaloSupportLink } from "@/components/zalo-support-link";
import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal-document";
import { shopZaloUrl } from "@/lib/server/support-contact";

const title = "Điều khoản sử dụng";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description: "Điều khoản khi sử dụng VOLT Store, đặt mua linh kiện, thanh toán, nhận hàng và gửi yêu cầu tìm linh kiện.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  const zalo = shopZaloUrl();

  return (
    <LegalDocument
      title={title}
      updatedAt="2026-12-16"
      sections={[
        {
          title: "Giới thiệu và phạm vi áp dụng",
          content: <p>Điều khoản này áp dụng khi bạn truy cập website VOLT Store, mua hàng hoặc gửi yêu cầu tìm linh kiện. Cách chúng tôi xử lý dữ liệu cá nhân được mô tả trong <Link href="/privacy">Chính sách bảo mật</Link>.</p>,
        },
        {
          title: "Tài khoản và trách nhiệm người dùng",
          content: <p>Bạn có thể đặt hàng hoặc gửi yêu cầu tìm linh kiện mà không cần tạo tài khoản. Khi đăng nhập bằng Google, bạn cần bảo vệ tài khoản và phiên đăng nhập của mình. Hãy cung cấp thông tin chính xác, cập nhật khi cần và chỉ gửi nội dung bạn có quyền chia sẻ.</p>,
        },
        {
          title: "Thông tin sản phẩm và giá bán",
          content: <p>Hãy kiểm tra thông số, khả năng tương thích và phiên bản linh kiện trước khi mua. Giá, tình trạng còn hàng, ưu đãi và phí giao hàng có thể thay đổi. Kiểm tra tổng thanh toán hiển thị ở bước đặt hàng trước khi gửi đơn.</p>,
        },
        {
          title: "Đặt hàng và xác nhận đơn hàng",
          content: <p>Đơn hàng được ghi nhận khi hệ thống xác nhận tạo đơn và hiển thị mã đơn. Nếu cung cấp email, bạn có thể nhận thông báo về đơn hàng. Hãy giữ mã đơn để tra cứu hoặc liên hệ hỗ trợ. Với đơn chuyển khoản, trạng thái thanh toán được cập nhật sau khi đối soát.</p>,
        },
        {
          title: "Phương thức thanh toán",
          content: <p>Đơn hàng được thanh toán bằng chuyển khoản ngân hàng qua VietQR. Hãy kiểm tra tài khoản nhận, số tiền và nội dung chuyển khoản theo thông tin hiển thị cho đơn.</p>,
        },
        {
          title: "Vận chuyển và giao nhận",
          content: <p>Phương thức và phí giao hàng hiển thị ở bước thanh toán theo địa chỉ và lựa chọn của bạn. Hãy cung cấp địa chỉ và số điện thoại người nhận chính xác. Bạn có thể xem trạng thái giao hàng và thông tin vận đơn khi được cập nhật trong phần <Link href="/track-order">Tra cứu đơn hàng</Link>.</p>,
        },
        {
          title: "Đổi trả và bảo hành",
          content: <p>Nếu sản phẩm có lỗi hoặc bạn cần hỗ trợ đổi trả, bảo hành, hãy liên hệ VOLT Store với mã đơn, tên sản phẩm và mô tả tình trạng. Điều kiện được xem xét theo thông tin bảo hành hoặc đổi trả đã công bố cho sản phẩm hoặc đã xác nhận khi mua, cùng các quyền của bạn theo pháp luật.</p>,
        },
        {
          title: "Dịch vụ tìm kiếm linh kiện theo yêu cầu",
          content: <p>Bạn có thể gửi yêu cầu miễn phí để VOLT Store tìm nguồn và tư vấn qua Zalo. Bạn quyết định mua sau khi trao đổi về khả năng cung cấp, giá và các điều kiện liên quan. Việc gửi biểu mẫu chưa tạo đơn hàng hay nghĩa vụ thanh toán.</p>,
        },
        {
          title: "Quyền sở hữu trí tuệ",
          content: <p>Nhãn hiệu, hình ảnh, bài viết và tài liệu trên website thuộc quyền của VOLT Store hoặc chủ sở hữu tương ứng. Việc sao chép, phân phối hoặc sử dụng thương mại cần được chủ sở hữu cho phép, trừ trường hợp pháp luật có quy định khác.</p>,
        },
        {
          title: "Giải quyết khiếu nại",
          content: <p>Hãy gửi mã đơn hoặc mã yêu cầu, nội dung khiếu nại và thông tin liên quan qua kênh ở mục 12 để VOLT Store kiểm tra. Nếu hai bên chưa giải quyết được qua trao đổi, bạn có thể sử dụng các phương thức giải quyết tranh chấp theo pháp luật.</p>,
        },
        {
          title: "Thay đổi điều khoản",
          content: <p>VOLT Store công bố bản sửa đổi và ngày cập nhật mới nhất trên trang này. Với giao dịch đã xác nhận, điều kiện đã thỏa thuận và quy định pháp luật có liên quan vẫn được áp dụng.</p>,
        },
        {
          title: "Thông tin liên hệ",
          content: (
            <p>
              Để được hỗ trợ, hãy liên hệ{" "}
              {zalo ? <ZaloSupportLink href={zalo}>VOLT Store qua Zalo</ZaloSupportLink> : "VOLT Store qua kênh hỗ trợ đã dùng để trao đổi về đơn hàng hoặc yêu cầu tìm linh kiện"}.
            </p>
          ),
        },
      ]}
    />
  );
}
