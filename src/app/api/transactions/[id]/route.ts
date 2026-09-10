import { NextResponse } from "next/server";
import {
  deleteTransaction,
  getTransactionById,
  updateTransaction,
} from "@/lib/storage";
import type { Transaction } from "@/types";
import { validateTransaction, validateTransactionPartial } from "@/lib/schemas";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const tx = await getTransactionById(id);
    if (!tx) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }
    return NextResponse.json(tx);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to read transaction" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const deleted = await deleteTransaction(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to delete transaction" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = validateTransactionPartial(
      (await request.json()) as Partial<Transaction>
    );
    const current = await getTransactionById(id);
    if (!current) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }
    const updated = await updateTransaction(
      validateTransaction({ ...current, ...body, id }),
    );
    return NextResponse.json(updated);
  } catch (e) {
    if (e instanceof Error && "issues" in e) {
      return NextResponse.json(
        { error: "Validation failed", details: (e as { issues: unknown }).issues },
        { status: 400 }
      );
    }
    console.error(e);
    return NextResponse.json(
      { error: "Failed to update transaction" },
      { status: 500 }
    );
  }
}
