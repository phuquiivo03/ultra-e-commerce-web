const columns = [
  ["reference", "Đơn hàng"],
  ["customer", "Khách hàng"],
  ["amount", "Tổng tiền"],
  ["payment", "Thanh toán"],
  ["fulfillment", "Trạng thái"],
  ["actions", "Thao tác"],
] as const;

export function OrderTableHead({ selection }: { selection?: React.ReactNode }) {
  return (
    <thead>
      <tr>
        {selection ? (
          <th scope="col" className="oms-column--selection">
            {selection}
          </th>
        ) : null}
        {columns.map(([key, label]) => (
          <th key={key} scope="col" className={`oms-column--${key}`}>
            {label}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function OrderTableSkeletonRows({
  selection = false,
}: {
  selection?: boolean;
}) {
  return Array.from({ length: 5 }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {selection ? (
        <td>
          <span className="oms-skeleton" />
        </td>
      ) : null}
      {columns.map(([key]) => (
        <td key={key}>
          <div className="oms-cell-stack">
            <span className="oms-skeleton" />
            <span className="oms-skeleton oms-skeleton--secondary" />
          </div>
        </td>
      ))}
    </tr>
  ));
}
