import { NextRequest, NextResponse } from "next/server";
import { findNearbyShops, getCatalog } from "@/lib/db";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const latParam = searchParams.get("lat");
  const lngParam = searchParams.get("lng");
  const shopId = searchParams.get("shopId");

  const lat = latParam ? Number(latParam) : undefined;
  const lng = lngParam ? Number(lngParam) : undefined;

  const shops = await findNearbyShops(lat, lng, 10);

  if (shopId) {
    const catalog = await getCatalog(shopId);
    return NextResponse.json({ shops, catalog });
  }

  return NextResponse.json({ shops });
}
