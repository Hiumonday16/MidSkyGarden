// Phân loại cây theo tài liệu "Cây trồng và chậu cây ở Việt Nam": sáu nhóm lớn, mỗi nhóm chia nhóm nhỏ, kèm vùng trồng tiêu biểu.
import { CROPS, type CropGroup } from '../core/config';

export const GROUP_ORDER: CropGroup[] = ['L', 'R', 'Q', 'D', 'C', 'H'];
/** Các nhóm nhỏ của từng nhóm, theo thứ tự hiện trong Sổ cây trồng. */
export const KINDS: [CropGroup, string, string[]][] = [
  ['L', 'Cây lấy hạt', ['rice', 'corn']],
  ['L', 'Cây lấy củ', ['sweetpotato']],
  ['R', 'Rau ăn lá', ['spinach']],
  ['R', 'Rau ăn quả', ['pumpkin', 'tomato']],
  ['R', 'Rau ăn củ', ['carrot']],
  ['R', 'Nấm ăn', ['mushroom']],
  ['Q', 'Quả nhiệt đới', ['mango', 'watermelon', 'lychee', 'pineapple', 'jackfruit', 'durian', 'dragonfruit', 'passionfruit']],
  ['Q', 'Cây có múi', ['kumquat', 'pomelo']],
  ['Q', 'Quả mọng, quả chùm', ['strawberry', 'grape', 'blueberry']],
  ['D', 'Gia vị', ['chili', 'ginger']],
  ['D', 'Dược liệu', ['artichoke', 'ginseng']],
  ['D', 'Hương liệu, tinh dầu', ['lavender', 'staranise']],
  ['C', 'Cây lấy búp và hạt', ['tea', 'coffee']],
  ['H', 'Hoa ngày Tết', ['apricot', 'peachblossom', 'orchid', 'peony', 'chrysanthemum']],
  ['H', 'Hoa vườn nhà', ['sunflower', 'tulip', 'daisy', 'rose', 'hydrangea', 'lotus', 'bougainvillea', 'moonflower']],
  ['H', 'Hoa đường phố, núi đồi', ['flamboyant', 'bauhinia', 'buckwheat', 'sesbania']],
  ['H', 'Bụi hoa', ['bush-violet', 'bush-rose', 'bush-meadow', 'bush-cosmos', 'bush-hydrangea', 'bush-daisy']],
  ['H', 'Hoa trên mây', ['crystal', 'starflower']],
];
const NB = 'Bắc Bộ', SH = 'đồng bằng sông Hồng', MT = 'miền Trung', TN = 'Tây Nguyên', DN = 'Đông Nam Bộ', CL = 'đồng bằng sông Cửu Long', LD = 'Lâm Đồng';
/** Vùng trồng tiêu biểu theo tài liệu; sâm Ngọc Linh theo tên núi. Cây tài liệu không nêu vùng thì không có ở đây. */
const REGIONS: Record<string, string[]> = {
  rice: [CL, SH], corn: [NB, TN], sweetpotato: [TN, MT, CL], carrot: [SH, LD], artichoke: [LD], tea: [NB, TN], coffee: [TN, NB], durian: [TN, DN, CL], mango: [CL, NB], dragonfruit: [MT, CL],
  lychee: [NB], passionfruit: [TN, NB], pomelo: [NB, MT, CL], kumquat: [NB, CL], grape: [MT], watermelon: [MT, DN, CL], jackfruit: [MT, DN, CL], staranise: [NB], ginseng: [TN], peachblossom: [SH, NB],
  tomato: [NB, LD], mushroom: [CL], apricot: [DN, CL],
};
export const regionOf = (crop: string) => (REGIONS[crop]?.join(', ') ?? '').replace(/^./, (c) => c.toUpperCase());
const PLACE = new Map(KINDS.flatMap(([, , all]) => all).map((id, i) => [id, i]));
/** Mọi cây xếp theo nhóm rồi nhóm nhỏ. */
export const BOOK = [...CROPS].sort((a, b) => PLACE.get(a.id)! - PLACE.get(b.id)!);
