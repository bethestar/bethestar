import "server-only";
import ntsData from "@/data/biz-code/nts-ksic10.json";
import k11Data from "@/data/biz-code/ksic10-11.json";
import kosmesData from "@/data/biz-code/kosmes-exclude.json";
import semasData from "@/data/biz-code/semas-exclude.json";
import ntsNewData from "@/data/biz-code/nts-new-2025.json";
import { createBizCode, type ExcludeRow } from "./bizCodeCore";

export * from "./bizCodeCore";

export const bizCode = createBizCode({
  nts: ntsData,
  k11: k11Data,
  kosmes: { ...kosmesData, rows: kosmesData.rows as ExcludeRow[] },
  semas: { ...semasData, rows: semasData.rows as ExcludeRow[] },
  ntsNew: ntsNewData,
});
