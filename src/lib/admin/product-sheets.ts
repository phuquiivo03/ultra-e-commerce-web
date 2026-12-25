import "server-only";
import { randomInt, sign } from "node:crypto";
import { RequestError } from "@/lib/server/security";

const tokenUrl = "https://oauth2.googleapis.com/token";
const headings = [
  "Tên sản phẩm", "Danh mục", "Biến thể", "SKU biến thể",
  "Giá bán (VND)", "Tồn kho", "Trạng thái biến thể",
];

export async function writeProductSheet(products: (string | number | null)[][]) {
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const email = process.env.GOOGLE_SHEETS_CLIENT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SHEETS_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!spreadsheetId || !/^[\w-]+$/.test(spreadsheetId) || !email || !privateKey) {
    throw new RequestError("Chưa cấu hình Google Sheets cho chức năng xuất sản phẩm.", 503);
  }

  const sheetId = randomInt(1, 2 ** 31);
  const title = `Sản phẩm ${new Date().toISOString().slice(0, 19).replace("T", " ").replaceAll(":", "-")} UTC ${sheetId}`;
  const rows = [headings, ...products].map((row) => ({
    values: row.map((value) => ({
      userEnteredValue: typeof value === "number" ? { numberValue: value } : { stringValue: value ?? "" },
    })),
  }));
  const body = JSON.stringify({
    requests: [
      { addSheet: { properties: { sheetId, title, gridProperties: { rowCount: rows.length, columnCount: headings.length, frozenRowCount: 1 } } } },
      { updateCells: { start: { sheetId, rowIndex: 0, columnIndex: 0 }, rows, fields: "userEnteredValue" } },
    ],
  });
  // shortcut: one atomic Sheets request, split into batches when exports exceed 2 MB.
  if (Buffer.byteLength(body) > 2_000_000) {
    throw new RequestError("Dữ liệu vượt quá dung lượng cho một lần xuất.", 413);
  }

  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: tokenUrl,
    iat: now,
    exp: now + 300,
  };
  const unsigned = [{ alg: "RS256", typ: "JWT" }, claims]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  const tokenResponse = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url")}`,
    }),
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  const token = tokenResponse.ok ? (await tokenResponse.json()).access_token : null;
  if (typeof token !== "string" || !token) {
    throw new RequestError("Google từ chối xác thực tài khoản xuất sản phẩm.", 502);
  }

  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(20_000),
    redirect: "error",
  });
  if (!response.ok) {
    throw new RequestError(
      response.status === 403 || response.status === 404
        ? "Kiểm tra mã Google Sheets và quyền Chỉnh sửa của tài khoản xuất sản phẩm."
        : "Google Sheets chưa thể ghi dữ liệu sản phẩm.",
      502,
    );
  }
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit#gid=${sheetId}`;
}
