import { NextResponse } from "next/server";
import {
  createTransaction,
  getTransactionById,
  readTransactions,
  updateTransaction,
} from "@/lib/storage";
import { validateTransaction } from "@/lib/schemas";

export async function GET() {
  try {
    const transactions = await readTransactions();
    return NextResponse.json(transactions);
  } catch (e) {
    console.error(e);
    return NextResponse.json(
      { error: "Failed to read transactions" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const transaction = validateTransaction(body);
    const existing = await getTransactionById(transaction.id);
    if (existing) {
      return NextResponse.json(
        { error: "Transaction with this ID already exists" },
        { status: 409 }
      );
    }
    const created = await createTransaction(transaction);
    return NextResponse.json(created, { status: 201 });
  } catch (e) {
    if (e instanceof Error && "issues" in e) {
      return NextResponse.json(
        { error: "Validation failed", details: (e as { issues: unknown }).issues },
        { status: 400 }
      );
    }
    console.error(e);
    return NextResponse.json(
      { error: "Failed to create transaction" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const transaction = validateTransaction(body);
    const updated = await updateTransaction(transaction);
    if (!updated) {
      return NextResponse.json(
        { error: "Transaction not found" },
        { status: 404 }
      );
    }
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
