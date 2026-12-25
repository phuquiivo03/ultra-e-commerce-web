import { LegalDocument } from "@/components/legal-document";
import type { Metadata } from "next";

const title = "Đổi trả & bảo hành";

export const metadata: Metadata = {
  title: `${title} | VOLT Store`,
  description:
    "Điều kiện và quy trình đổi trả, bảo hành linh kiện tại VOLT Store.",
  alternates: { canonical: "/doi-tra-bao-hanh" },
};

export default function ReturnsAndWarrantyPage() {
  return (
    <LegalDocument
      title={title}
      intro="Nhằm đảm bảo quyền lợi khách hàng và chất lượng sản phẩm, cửa hàng áp dụng chính sách đổi trả và bảo hành đối với các sản phẩm linh kiện điện tử theo những quy định dưới đây."
      sections={[
        {
          title: "Chính sách đổi trả",
          content: (
            <>
              <h3>1.1. Thời gian đổi trả</h3>
              <p>
                Cửa hàng hỗ trợ tiếp nhận yêu cầu đổi trả trong vòng 05 ngày kể
                từ ngày khách hàng nhận được sản phẩm.
              </p>
              <h3>1.2. Các trường hợp được hỗ trợ đổi trả</h3>
              <p>Khách hàng có thể yêu cầu đổi trả trong các trường hợp:</p>
              <ul>
                <li>Sản phẩm bị lỗi kỹ thuật từ nhà sản xuất.</li>
                <li>
                  Cửa hàng giao sai sản phẩm hoặc sai số lượng so với đơn đặt
                  hàng.
                </li>
                <li>Sản phẩm bị hư hỏng trong quá trình vận chuyển.</li>
                <li>Khách hàng mua nhầm sản phẩm.</li>
              </ul>
              <p>
                Đối với trường hợp mua nhầm, sản phẩm cần đáp ứng điều kiện đổi
                trả và được cửa hàng kiểm tra, xác nhận trước khi chấp thuận.
              </p>
              <h3>1.3. Điều kiện đổi trả</h3>
              <p>Sản phẩm yêu cầu đổi trả cần:</p>
              <ul>
                <li>Được thông báo trong thời hạn quy định.</li>
                <li>
                  Có thông tin đơn hàng hoặc bằng chứng mua hàng tại cửa hàng.
                </li>
                <li>
                  Cung cấp hình ảnh hoặc video thể hiện tình trạng sản phẩm khi
                  có yêu cầu.
                </li>
                <li>
                  Được cửa hàng kiểm tra và xác nhận đủ điều kiện đổi trả.
                </li>
              </ul>
              <p>
                Đối với sản phẩm mua nhầm, cửa hàng sẽ xem xét tình trạng thực
                tế trước khi quyết định hỗ trợ.
              </p>
            </>
          ),
        },
        {
          title: "Chính sách bảo hành",
          content: (
            <>
              <h3>2.1. Sản phẩm được áp dụng bảo hành</h3>
              <p>Cửa hàng áp dụng bảo hành đối với các nhóm sản phẩm:</p>
              <ul>
                <li>Vi điều khiển.</li>
                <li>Board mạch điện tử.</li>
                <li>Cảm biến.</li>
              </ul>
              <p>
                Thời gian và điều kiện bảo hành cụ thể được xác định theo từng
                sản phẩm hoặc thông tin công bố tại thời điểm mua hàng.
              </p>
              <h3>2.2. Sản phẩm không áp dụng bảo hành</h3>
              <p>
                Các sản phẩm tiêu hao và phụ kiện không thuộc phạm vi bảo hành
                của cửa hàng, trừ trường hợp có thông báo riêng.
              </p>
              <h3>2.3. Các trường hợp không được bảo hành</h3>
              <p>
                Cửa hàng từ chối bảo hành đối với các sản phẩm có hư hỏng xuất
                phát từ những nguyên nhân sau:
              </p>
              <ul>
                <li>Sản phẩm bị cháy do đấu nối sai nguồn điện.</li>
                <li>
                  Sử dụng sai điện áp hoặc vượt quá thông số kỹ thuật cho phép.
                </li>
                <li>
                  Sản phẩm bị vào nước, oxy hóa hoặc chịu tác động vật lý gây hư
                  hỏng.
                </li>
                <li>
                  Khách hàng tự ý sửa chữa, can thiệp hoặc thay đổi kết cấu sản
                  phẩm.
                </li>
              </ul>
            </>
          ),
        },
        {
          title: "Quy trình tiếp nhận đổi trả và bảo hành",
          content: (
            <>
              <p>Khách hàng thực hiện theo các bước:</p>
              <ol>
                <li>
                  <strong>Liên hệ cửa hàng</strong>
                  <p>
                    Thông báo tình trạng sản phẩm qua Zalo hoặc các kênh liên hệ
                    được công bố trên website.
                  </p>
                </li>
                <li>
                  <strong>Cung cấp thông tin</strong>
                  <p>
                    Gửi thông tin đơn hàng, hình ảnh hoặc video mô tả lỗi sản
                    phẩm để cửa hàng kiểm tra sơ bộ.
                  </p>
                </li>
                <li>
                  <strong>Kiểm tra sản phẩm</strong>
                  <p>
                    Cửa hàng tiếp nhận và kiểm tra tình trạng thực tế để xác
                    định nguyên nhân cũng như điều kiện đổi trả hoặc bảo hành.
                  </p>
                </li>
                <li>
                  <strong>Thông báo phương án xử lý</strong>
                  <p>
                    Sau khi kiểm tra, cửa hàng sẽ thông báo phương án hỗ trợ phù
                    hợp.
                  </p>
                </li>
              </ol>
            </>
          ),
        },
        {
          title: "Hình thức xử lý",
          content: (
            <>
              <p>
                Đối với sản phẩm đáp ứng điều kiện đổi trả hoặc bảo hành, phương
                án xử lý ưu tiên là đổi sản phẩm mới.
              </p>
              <p>
                Tùy theo tình trạng sản phẩm, nguyên nhân lỗi và khả năng đáp
                ứng, cửa hàng sẽ xem xét phương án xử lý phù hợp trong từng
                trường hợp.
              </p>
            </>
          ),
        },
        {
          title: "Chi phí vận chuyển khi đổi trả và bảo hành",
          content: (
            <>
              <p>
                Đối với các trường hợp được cửa hàng xác nhận đủ điều kiện đổi
                trả hoặc bảo hành, cửa hàng hỗ trợ một chiều phí vận chuyển.
              </p>
              <p>Chiều vận chuyển còn lại do khách hàng thanh toán.</p>
              <p>
                Chi phí vận chuyển được áp dụng theo hình thức và đơn vị vận
                chuyển thực tế.
              </p>
            </>
          ),
        },
        {
          title: "Lưu ý dành cho khách hàng",
          content: (
            <>
              <ul>
                <li>
                  Khách hàng nên kiểm tra sản phẩm ngay sau khi nhận hàng.
                </li>
                <li>
                  Khi phát hiện sản phẩm có dấu hiệu bất thường, cần liên hệ cửa
                  hàng sớm để được hỗ trợ.
                </li>
                <li>
                  Không tự ý sửa chữa hoặc can thiệp vào sản phẩm khi phát hiện
                  lỗi kỹ thuật.
                </li>
                <li>
                  Nên giữ lại thông tin đơn hàng và hình ảnh sản phẩm để thuận
                  tiện cho quá trình xác minh.
                </li>
              </ul>
              <p>
                Cửa hàng luôn cố gắng tiếp nhận và xử lý các yêu cầu đổi trả,
                bảo hành một cách minh bạch, đảm bảo quyền lợi hợp lý cho khách
                hàng.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
