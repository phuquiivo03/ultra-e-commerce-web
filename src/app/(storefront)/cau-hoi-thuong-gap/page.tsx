import { LegalDocument } from "@/components/legal-document";
import type { Metadata } from "next";

const title = "Câu hỏi thường gặp";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description:
    "Giải đáp về tồn kho, đặt hàng, thanh toán và hỗ trợ kỹ thuật tại VOLT Store.",
  alternates: { canonical: "/cau-hoi-thuong-gap" },
};

export default function FaqPage() {
  return (
    <LegalDocument
      title={title}
      intro="Dưới đây là những câu hỏi thường gặp khi mua sắm tại cửa hàng. Nếu chưa tìm thấy thông tin cần thiết, khách hàng có thể liên hệ trực tiếp với chúng tôi để được hỗ trợ."
      sections={[
        {
          title:
            "Cửa hàng có chính sách giá sỉ hoặc ưu đãi cho khách mua số lượng lớn không?",
          content: (
            <>
              <p>
                Có. Khách hàng mua số lượng lớn hoặc hợp tác lâu dài với cửa
                hàng sẽ được xem xét áp dụng chính sách hoa hồng theo giá trị và
                doanh số mua hàng.
              </p>
              <p>Vui lòng liên hệ cửa hàng để được tư vấn chính sách cụ thể.</p>
            </>
          ),
        },
        {
          title: "Sản phẩm hiển thị trên website có sẵn hàng không?",
          content: (
            <>
              <p>
                Các sản phẩm đang hiển thị trên website là những mặt hàng cửa
                hàng có sẵn để phục vụ nhu cầu mua sắm của khách hàng.
              </p>
              <p>
                Trong một số trường hợp, tình trạng tồn kho có thể thay đổi theo
                thời điểm. Nếu cần xác nhận số lượng lớn, khách hàng nên liên hệ
                trước khi đặt hàng.
              </p>
            </>
          ),
        },
        {
          title: "Tôi có thể yêu cầu kiểm tra linh kiện trước khi giao không?",
          content: (
            <>
              <p>
                Có. Khách hàng có thể yêu cầu cửa hàng kiểm tra và chạy thử sản
                phẩm trước khi giao.
              </p>
              <p>
                Đối với những sản phẩm có thể kiểm tra chức năng, cửa hàng sẽ
                thực hiện kiểm tra và gửi hình ảnh xác nhận thiết bị hoạt động
                tốt qua Zalo của khách hàng trước khi gửi hàng.
              </p>
            </>
          ),
        },
        {
          title: "Cửa hàng có hỗ trợ xuất hóa đơn VAT không?",
          content: (
            <>
              <p>
                Có. Cửa hàng hỗ trợ xuất hóa đơn theo yêu cầu của khách hàng.
              </p>
              <p>
                Khách hàng vui lòng cung cấp đầy đủ thông tin xuất hóa đơn khi
                đặt hàng hoặc liên hệ với cửa hàng để được hướng dẫn.
              </p>
            </>
          ),
        },
        {
          title:
            "Tôi đã chuyển khoản nhưng chưa nhận được xác nhận đơn hàng thì phải làm sao?",
          content: (
            <>
              <p>
                Trong trường hợp đã chuyển khoản nhưng chưa nhận được xác nhận
                thanh toán, khách hàng vui lòng:
              </p>
              <ul>
                <li>
                  Chụp ảnh biên lai hoặc giao dịch chuyển khoản thành công.
                </li>
                <li>Liên hệ cửa hàng qua Zalo.</li>
                <li>
                  Gửi thông tin giao dịch để cửa hàng đối chiếu và xác nhận
                  thanh toán.
                </li>
              </ul>
              <p>
                Sau khi kiểm tra giao dịch, cửa hàng sẽ hỗ trợ cập nhật tình
                trạng đơn hàng.
              </p>
            </>
          ),
        },
        {
          title: "Sau khi mua hàng, tôi có được hỗ trợ kỹ thuật không?",
          content: (
            <>
              <p>
                Có. Cửa hàng luôn sẵn sàng hỗ trợ khách hàng trong quá trình sử
                dụng sản phẩm.
              </p>
              <p>
                Đội ngũ kỹ sư của cửa hàng sẽ hướng dẫn và giải đáp các vấn đề
                liên quan đến:
              </p>
              <ul>
                <li>Lựa chọn và sử dụng linh kiện điện tử.</li>
                <li>Hướng dẫn đấu nối module và cảm biến.</li>
                <li>Hỗ trợ kết nối các thiết bị.</li>
                <li>
                  Hướng dẫn lập trình cơ bản với Arduino, ESP32 và các nền tảng
                  tương tự.
                </li>
                <li>
                  Giải đáp các vấn đề kỹ thuật liên quan đến sản phẩm đã mua.
                </li>
              </ul>
              <p>
                Chúng tôi mong muốn không chỉ cung cấp linh kiện mà còn đồng
                hành cùng khách hàng trong quá trình nghiên cứu, học tập và phát
                triển các dự án điện tử.
              </p>
            </>
          ),
        },
        {
          title: "Tôi cần liên hệ với cửa hàng bằng cách nào?",
          content: (
            <>
              <p>
                Khách hàng có thể liên hệ với cửa hàng thông qua Zalo, Facebook
                hoặc số điện thoại được công bố trên website để được hỗ trợ về
                sản phẩm, đơn hàng và các vấn đề kỹ thuật.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
