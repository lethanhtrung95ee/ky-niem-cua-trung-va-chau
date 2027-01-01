import { t } from "./lang.ts";

/** The cats that can walk over the page. Their pictures are pets/<id>.png in the private repository, not here. */
export const PETS: [id: string, name: string][] = [
  ["pink", t("Pink", "Hồng")], ["black", t("Black", "Đen")], ["grey", t("Grey", "Xám")], ["gold", t("Brown", "Nâu")],
  ["purple", t("Purple", "Tím")], ["red", t("Red", "Đỏ")], ["yellow", t("Yellow", "Vàng")],
];
export const petPath = (id: string) => `pets/${id}.png`;
