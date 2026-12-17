/** Planned for M3. A closed dialog cannot verify physical output. */
export interface PrintAdapter {
  print(ticket: {
    snapshotId: string;
    kind: "kitchen" | "customer";
    widthMm: 58 | 80;
    copy: boolean;
  }): Promise<"unknown" | "failed">;
}
