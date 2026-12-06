import { orderRoute } from "@/lib/server/order-route";
export const POST = (request: Request) => orderRoute(request, false, true);
