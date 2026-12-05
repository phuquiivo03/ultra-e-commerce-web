"use client";
export function PrintButton() {
  return (
    <button
      type="button"
      className="admin-button oms-no-print"
      onClick={() => window.print()}
    >
      In tài liệu
    </button>
  );
}
