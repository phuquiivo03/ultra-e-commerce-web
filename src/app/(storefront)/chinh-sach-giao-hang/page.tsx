import { LegalDocument } from "@/components/legal-document";
import type { Metadata } from "next";

const title = "Chính sách giao hàng";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description: "Phạm vi, chi phí và thời gian giao hàng tại VOLT Store.",
  alternates: { canonical: "/chinh-sach-giao-hang" },
};

export default function ShippingPolicyPage() {
  return (
    <LegalDocument
      title={title}
      intro="Cửa hàng hỗ trợ giao hàng trên toàn quốc, nhằm giúp khách hàng dễ dàng mua sắm các sản phẩm linh kiện điện tử, Arduino, ESP32, IoT và thiết bị robot ở mọi tỉnh thành."
      sections={[
        {
          title: "Phạm vi giao hàng",
          content: (
            <>
              <p>
                Cửa hàng nhận giao hàng trên toàn lãnh thổ Việt Nam thông qua
                các đơn vị vận chuyển phù hợp.
              </p>
              <p>Các đơn vị vận chuyển có thể được sử dụng:</p>
              <ul>
                <li>Viettel Post.</li>
                <li>Giao Hàng Nhanh (GHN).</li>
                <li>Giao Hàng Tiết Kiệm (GHTK).</li>
                <li>VNPost.</li>
                <li>Grab.</li>
                <li>Các đơn vị vận chuyển khác tùy theo từng thời điểm.</li>
              </ul>
              <p>
                Cửa hàng sẽ lựa chọn đơn vị vận chuyển phù hợp dựa trên địa chỉ
                nhận hàng, thời gian giao hàng và điều kiện thực tế.
              </p>
            </>
          ),
        },
        {
          title: "Phí vận chuyển",
          content: (
            <>
              <p>Cửa hàng áp dụng chính sách phí vận chuyển như sau:</p>
              <h3>2.1. Miễn phí vận chuyển</h3>
              <p>
                Miễn phí vận chuyển đối với đơn hàng có giá trị từ 200.000 VNĐ
                trở lên.
              </p>
              <h3>2.2. Đơn hàng dưới 200.000 VNĐ</h3>
              <p>
                Phí vận chuyển tiêu chuẩn dự kiến từ 15.000 – 20.000 VNĐ/đơn
                hàng.
              </p>
              <p>
                Phí vận chuyển được cộng vào tổng giá trị đơn hàng trước khi
                thanh toán.
              </p>
              <p>
                Mức phí thực tế có thể thay đổi tùy theo địa chỉ nhận hàng, khối
                lượng, kích thước kiện hàng và đơn vị vận chuyển.
              </p>
              <h3>2.3. Giao hàng hỏa tốc</h3>
              <p>
                Đối với khách hàng có nhu cầu nhận hàng gấp, vui lòng liên hệ
                cửa hàng qua Zalo để được hỗ trợ đặt dịch vụ giao hàng hỏa tốc.
              </p>
              <p>
                Chi phí giao hàng hỏa tốc được tính theo mức phí thực tế của đơn
                vị vận chuyển.
              </p>
            </>
          ),
        },
        {
          title: "Thời gian giao hàng",
          content: (
            <>
              <p>Thời gian giao hàng dự kiến:</p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Khu vực nhận hàng</th>
                    <th scope="col">Thời gian dự kiến</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Nội thành</th>
                    <td>1–2 ngày</td>
                  </tr>
                  <tr>
                    <th scope="row">Các tỉnh, thành phố khác</th>
                    <td>2–5 ngày</td>
                  </tr>
                </tbody>
              </table>
              <p>
                Thời gian trên được tính từ khi đơn hàng được xác nhận và bàn
                giao cho đơn vị vận chuyển.
              </p>
              <p>
                Thời gian giao hàng thực tế có thể thay đổi do điều kiện thời
                tiết, ngày lễ, tình trạng vận chuyển hoặc các yếu tố khách quan
                khác.
              </p>
            </>
          ),
        },
        {
          title: "Quy trình kiểm tra và đóng gói",
          content: (
            <>
              <p>
                Đối với các sản phẩm linh kiện điện tử, cửa hàng chú trọng khâu
                kiểm tra và đóng gói trước khi giao đến khách hàng.
              </p>
              <p>Quy trình thực hiện:</p>
              <ol>
                <li>
                  <strong>Kiểm tra sản phẩm</strong>
                  <p>
                    Kiểm tra chủng loại, số lượng và tình trạng bên ngoài của
                    sản phẩm theo đơn đặt hàng.
                  </p>
                </li>
                <li>
                  <strong>Kiểm tra hoạt động (nếu phù hợp)</strong>
                  <p>
                    Các linh kiện có thể kiểm tra chức năng hoặc thử nghiệm hoạt
                    động trước khi giao, tùy theo đặc tính và điều kiện kiểm tra
                    của từng sản phẩm.
                  </p>
                </li>
                <li>
                  <strong>Chụp ảnh sản phẩm</strong>
                  <p>
                    Cửa hàng chụp hình sản phẩm thực tế và gửi đến khách hàng
                    thông qua Zalo theo số điện thoại đã cung cấp trước khi gửi
                    hàng.
                  </p>
                </li>
                <li>
                  <strong>Đóng gói</strong>
                  <p>
                    Sản phẩm được đóng gói phù hợp với đặc tính linh kiện, có
                    biện pháp bảo vệ và chống va đập nhằm hạn chế hư hỏng trong
                    quá trình vận chuyển.
                  </p>
                </li>
                <li>
                  <strong>Bàn giao vận chuyển</strong>
                  <p>
                    Sau khi hoàn tất kiểm tra và đóng gói, đơn hàng được bàn
                    giao cho đơn vị vận chuyển.
                  </p>
                </li>
              </ol>
            </>
          ),
        },
        {
          title: "Trách nhiệm của khách hàng khi nhận hàng",
          content: (
            <>
              <p>Để đảm bảo quyền lợi, khách hàng nên:</p>
              <ul>
                <li>Kiểm tra tình trạng bên ngoài của kiện hàng khi nhận.</li>
                <li>Đối chiếu sản phẩm và số lượng theo đơn đặt hàng.</li>
                <li>
                  Chụp ảnh hoặc quay video khi phát hiện kiện hàng có dấu hiệu
                  móp méo, hư hỏng hoặc bất thường.
                </li>
                <li>
                  Liên hệ cửa hàng sớm nếu phát hiện sản phẩm không đúng đơn
                  hàng hoặc có vấn đề trong quá trình vận chuyển.
                </li>
              </ul>
            </>
          ),
        },
        {
          title: "Thông tin hỗ trợ giao hàng",
          content: (
            <>
              <p>
                Nếu cần kiểm tra tình trạng đơn hàng, thay đổi thông tin nhận
                hàng hoặc yêu cầu giao hỏa tốc, khách hàng vui lòng liên hệ cửa
                hàng qua Zalo hoặc các kênh liên lạc được công bố trên website.
              </p>
              <p>
                Cửa hàng sẽ tiếp nhận và hỗ trợ xử lý theo tình trạng thực tế
                của đơn hàng.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
