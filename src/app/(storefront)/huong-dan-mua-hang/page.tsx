import { LegalDocument } from "@/components/legal-document";
import type { Metadata } from "next";

const title = "Hướng dẫn mua hàng";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description:
    "Cách đặt mua linh kiện, thanh toán và nhận hàng tại VOLT Store.",
  alternates: { canonical: "/huong-dan-mua-hang" },
};

export default function BuyingGuidePage() {
  return (
    <LegalDocument
      title={title}
      intro="Nhằm giúp khách hàng dễ dàng lựa chọn và đặt mua các sản phẩm linh kiện điện tử, Arduino, ESP32, IoT và thiết bị robot, chúng tôi cung cấp nhiều hình thức mua hàng thuận tiện cùng quy trình xử lý đơn hàng rõ ràng."
      sections={[
        {
          title: "Các hình thức đặt hàng",
          content: (
            <>
              <p>Khách hàng có thể lựa chọn một trong những hình thức sau:</p>
              <ul>
                <li>
                  Đặt hàng trực tiếp trên website: Truy cập cửa hàng, lựa chọn
                  sản phẩm và tiến hành đặt hàng trực tuyến.
                </li>
                <li>
                  Đặt hàng qua Zalo: Liên hệ với cửa hàng để được tư vấn sản
                  phẩm và hỗ trợ đặt hàng.
                </li>
                <li>
                  Đặt hàng qua Facebook: Gửi thông tin sản phẩm cần mua qua
                  trang Facebook của cửa hàng.
                </li>
                <li>
                  Đặt hàng qua điện thoại: Liên hệ trực tiếp để được hỗ trợ lựa
                  chọn và xác nhận đơn hàng.
                </li>
              </ul>
            </>
          ),
        },
        {
          title: "Quy trình đặt hàng trên website",
          content: (
            <>
              <p>Khách hàng thực hiện theo các bước sau:</p>
              <ol>
                <li>
                  <strong>Chọn cách đặt hàng</strong>
                  <p>
                    Bạn có thể đặt hàng không cần tài khoản hoặc đăng nhập bằng
                    Google trước khi mua.
                  </p>
                </li>
                <li>
                  <strong>Lựa chọn sản phẩm</strong>
                  <p>
                    Tìm kiếm sản phẩm cần mua, kiểm tra thông tin, hình ảnh và
                    thông số kỹ thuật trước khi đặt hàng.
                  </p>
                </li>
                <li>
                  <strong>Thêm vào giỏ hàng</strong>
                  <p>Chọn số lượng sản phẩm mong muốn và thêm vào giỏ hàng.</p>
                </li>
                <li>
                  <strong>Điền thông tin nhận hàng</strong>
                  <p>
                    Cung cấp đầy đủ thông tin người nhận, số điện thoại và địa
                    chỉ giao hàng.
                  </p>
                </li>
                <li>
                  <strong>Xác nhận đơn hàng</strong>
                  <p>
                    Kiểm tra lại danh sách sản phẩm, số lượng, thông tin nhận
                    hàng và tổng giá trị đơn hàng trước khi xác nhận.
                  </p>
                </li>
                <li>
                  <strong>Thanh toán</strong>
                  <p>
                    Thực hiện chuyển khoản ngân hàng theo thông tin thanh toán
                    của cửa hàng.
                  </p>
                </li>
                <li>
                  <strong>Giao hàng</strong>
                  <p>
                    Sau khi xác nhận thanh toán và đơn hàng, cửa hàng tiến hành
                    chuẩn bị sản phẩm và bàn giao cho đơn vị vận chuyển.
                  </p>
                </li>
              </ol>
            </>
          ),
        },
        {
          title: "Các hình thức thanh toán",
          content: (
            <>
              <p>Hiện tại, cửa hàng hỗ trợ các hình thức thanh toán sau:</p>
              <h3>3.1. Chuyển khoản ngân hàng</h3>
              <p>Áp dụng đối với đơn hàng đặt trực tiếp trên website.</p>
              <p>
                Khách hàng thực hiện chuyển khoản ngay sau khi đặt hàng theo
                thông tin tài khoản ngân hàng được cửa hàng cung cấp.
              </p>
              <h3>3.2. Thanh toán tiền mặt</h3>
              <p>
                Áp dụng đối với khách hàng đặt mua qua Zalo và nhận hàng trực
                tiếp tại cửa hàng hoặc theo thỏa thuận với cửa hàng.
              </p>
              <p>
                Lưu ý: Cửa hàng hiện không áp dụng hình thức thanh toán khi nhận
                hàng (COD).
              </p>
            </>
          ),
        },
        {
          title: "Tư vấn kỹ thuật và kiểm tra sản phẩm",
          content: (
            <>
              <p>
                Đối với các sản phẩm linh kiện điện tử, việc lựa chọn đúng chủng
                loại và thông số kỹ thuật rất quan trọng.
              </p>
              <p>Vì vậy, khách hàng có thể liên hệ với cửa hàng để được:</p>
              <ul>
                <li>
                  Tư vấn lựa chọn linh kiện phù hợp với nhu cầu sử dụng và dự
                  án.
                </li>
                <li>
                  Hỗ trợ kiểm tra thông số kỹ thuật và khả năng tương thích giữa
                  các linh kiện.
                </li>
                <li>
                  Giải đáp các thắc mắc liên quan đến sản phẩm trước khi mua.
                </li>
                <li>Kiểm tra và thử nghiệm linh kiện trước khi giao hàng.</li>
              </ul>
              <p>
                Cửa hàng luôn hướng đến việc cung cấp đúng sản phẩm, đảm bảo khả
                năng sử dụng và hỗ trợ khách hàng lựa chọn linh kiện phù hợp.
              </p>
            </>
          ),
        },
        {
          title: "Thông tin hỗ trợ mua hàng",
          content: (
            <>
              <p>
                Nếu cần tư vấn sản phẩm, hỗ trợ đặt hàng hoặc giải đáp các vấn
                đề liên quan đến đơn hàng, khách hàng vui lòng liên hệ với cửa
                hàng qua các kênh liên lạc được công bố trên website.
              </p>
              <p>
                Chúng tôi luôn sẵn sàng hỗ trợ để quá trình lựa chọn và mua sắm
                linh kiện điện tử của khách hàng được thuận tiện nhất.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
