import "server-only";
import ntsData from "@/data/biz-code/nts-ksic10.json";
import k11Data from "@/data/biz-code/ksic10-11.json";
import kosmesData from "@/data/biz-code/kosmes-exclude.json";
import { createBizCode, type KosmesRow } from "./bizCodeCore";

export * from "./bizCodeCore";

export const bizCode = createBizCode({
  nts: ntsData,
  k11: k11Data,
  kosmes: { ...kosmesData, rows: kosmesData.rows as KosmesRow[] },
});
