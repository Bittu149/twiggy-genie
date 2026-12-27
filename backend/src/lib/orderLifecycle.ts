import type { Order } from "@prisma/client";
import { prisma } from "./prisma.js";

export const ORDER_STAGES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export type OrderStage = (typeof ORDER_STAGES)[number] | "CANCELLED";

// Automatic progression timeline (seconds from order creation)
const STAGE_THRESHOLDS_SEC: Array<{ minSec: number; stage: OrderStage }> = [
  { minSec: 120, stage: "DELIVERED" },
  { minSec: 75, stage: "OUT_FOR_DELIVERY" },
  { minSec: 35, stage: "PREPARING" },
  { minSec: 12, stage: "ACCEPTED" },
  { minSec: 0, stage: "PLACED" },
];

export function computeExpectedStatus(
  createdAt: Date,
  currentStatus: string
): OrderStage {
  if (currentStatus === "CANCELLED" || currentStatus === "DELIVERED") {
    return currentStatus as OrderStage;
  }

  const elapsedSec = (Date.now() - createdAt.getTime()) / 1000;
  let timeStage: OrderStage = "PLACED";
  for (const entry of STAGE_THRESHOLDS_SEC) {
    if (elapsedSec >= entry.minSec) {
      timeStage = entry.stage;
      break;
    }
  }

  const currentIdx = ORDER_STAGES.indexOf(
    currentStatus as (typeof ORDER_STAGES)[number]
  );
  const timeIdx = ORDER_STAGES.indexOf(
    timeStage as (typeof ORDER_STAGES)[number]
  );

  // Never move backwards (in case status was manually advanced)
  if (currentIdx >= 0 && currentIdx > timeIdx) {
    return currentStatus as OrderStage;
  }
  return timeStage;
}

export async function syncOrderStatus<T extends Order>(order: T): Promise<T> {
  const nextStatus = computeExpectedStatus(order.createdAt, order.status);
  if (nextStatus !== order.status) {
    await prisma.order.update({
      where: { id: order.id },
      data: { status: nextStatus },
    });
    return { ...order, status: nextStatus };
  }
  return order;
}

export function getNextStage(currentStatus: string): OrderStage | null {
  const idx = ORDER_STAGES.indexOf(
    currentStatus as (typeof ORDER_STAGES)[number]
  );
  if (idx === -1 || idx >= ORDER_STAGES.length - 1) return null;
  return ORDER_STAGES[idx + 1];
}