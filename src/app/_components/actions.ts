"use server";

import { getReleases } from "@/lib/db/query";

export const action = async ({ skip, premium }:{ skip?: number, premium: boolean }) => {
  return getReleases({ skip, premium })
}