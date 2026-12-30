import Link from "next/link";

export function ProductBuyingGuide() {
  return (
    <section className="pdp-section pdp-buying-guide">
      <h2>LƯU Ý KHI ĐẶT HÀNG</h2>
      <p>Để đảm bảo quyền lợi trong quá trình mua hàng, bạn vui lòng lưu ý:</p>
      <ul>
        <li>
          Tìm hiểu kỹ thông tin và thông số kỹ thuật của hàng hóa trước khi đặt
          hàng.
        </li>
        <li>
          Đọc kỹ <Link href="/huong-dan-mua-hang">Hướng dẫn mua hàng</Link>
          {" – "}
          <Link href="/chinh-sach-giao-hang">Chính sách giao hàng</Link>
          {" – "}
          <Link href="/doi-tra-bao-hanh">Đổi trả &amp; bảo hành</Link> của
          VOLTSTORE
        </li>
        <li>
          Nếu chưa chắc chắn hàng hóa có phù hợp với nhu cầu sử dụng hoặc dự án
          của mình hay không, bạn vui lòng liên hệ Zalo để được tư vấn trước khi
          đặt hàng và thanh toán.
        </li>
      </ul>
      <h3>HÌNH THỨC MUA HÀNG</h3>
      <ol>
        <li>
          Đặt hàng và thanh toán trực tiếp trên website voltstore.id.vn để được
          vận chuyển qua đơn vị vận chuyển trong vòng 2-3 ngày ở nội thành
          TP.HCM, 3-5 ngày ở các tỉnh thành khác.
        </li>
        <li>
          Nhắn tin trực tiếp qua số điện thoại Zalo của admin để trao đổi đặt
          hàng, tư vấn linh kiện và vận chuyển đơn hàng.
        </li>
        <li>
          Nhận linh kiện tại cửa hàng bạn sẽ phải nhắn tin trước cho shop để
          shop soạn linh kiện và bạn đến lấy tại chỉ địa shop. Bạn được miễn phí
          vận chuyển.
        </li>
        <li>
          Đối với các đơn hỏa tốc, shop sẽ hỗ trợ book các dịch vụ vận chuyển
          với grab-bee-xanhSM để tối giảm chi phi cho khách hàng. Chi phí vận
          chuyển này khách hàng sẽ chi trả toàn bộ cho bên vận chuyển.
        </li>
      </ol>
      <h3>THANH TOÁN KHI MUA HÀNG ( 2 cách thức)</h3>
      <ol>
        <li>
          Chuyển khoản: Quý khách vui lòng thanh toán trước khi đặt hàng online
          qua website hoặc qua zalo.
        </li>
        <li>
          Tiền mặt: Quý khách đến cửa hàng lấy hàng sau đó thanh toán cho cửa
          hàng.
        </li>
      </ol>
    </section>
  );
}
