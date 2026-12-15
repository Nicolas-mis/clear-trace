"use server";

import { refresh } from "next/cache";
import { newPairingCode } from "@/lib/devices";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

export type PairingCodeResult =
  | { ok: true; code: string; expiresAt: string }
  | { ok: false; message: string }
  | null;

// Task 25: create a one-time 6-digit code that expires in 10 minutes.
// Any older code of this owner is replaced.
export async function createPairingCodeAction(): Promise<PairingCodeResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: "You are not logged in." };
  const supabase = await createClient();

  await supabase.from("pairing_codes").delete().eq("owner_id", user.id);

  for (let attempt = 0; attempt < 5; attempt++) {
    // expires_at uses the database default: now() + 10 minutes.
    const { data, error } = await supabase
      .from("pairing_codes")
      .insert({ code: newPairingCode(), owner_id: user.id })
      .select("code, expires_at")
      .single();
    if (!error) return { ok: true, code: data.code, expiresAt: data.expires_at };
    if (error.code !== "23505") return { ok: false, message: error.message };
    // 23505: that code is in use by someone else right now; pick another.
  }
  return { ok: false, message: "Could not create a code. Try again." };
}

// Unpair: delete the device so its token stops working immediately.
export async function removeDeviceAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("You are not logged in.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("devices")
    .delete()
    .eq("id", String(formData.get("id")))
    .eq("owner_id", user.id);
  if (error) throw new Error(error.message);
  refresh();
}
