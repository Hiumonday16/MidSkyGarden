// Mọi con số cân bằng nằm ở đây (plan 1.2, mục 4–7 và 11; thời gian cây và M3 chỉnh sau đợt chơi thử). Không hardcode ở UI.

export type Rarity = 0 | 1 | 2 | 3 | 4;

/** Cây lương thực, Rau màu, Cây ăn quả, Dược liệu, Cây công nghiệp, Hoa. Nhóm nhỏ và vùng trồng ở ui/croplist.ts. */
export type CropGroup = 'L' | 'R' | 'Q' | 'D' | 'C' | 'H';
export const GROUPS: Record<CropGroup, { name: string; icon: string }> = {
  L: { name: 'Cây lương thực', icon: '🌾' }, R: { name: 'Rau màu', icon: '🥬' }, Q: { name: 'Cây ăn quả', icon: '🍊' },
  D: { name: 'Gia vị, dược liệu', icon: '🌿' }, C: { name: 'Cây công nghiệp', icon: '☕' }, H: { name: 'Hoa, cây cảnh', icon: '🌸' },
};
export const SEASONS = [{ name: 'Xuân', icon: '🌸' }, { name: 'Hạ', icon: '☀️' }, { name: 'Thu', icon: '🍂' }, { name: 'Đông', icon: '❄️' }];
/** Mỗi mùa dài một tuần, chung cho mọi người. Cây đúng vụ bán đắt hơn từng này phần trăm. */
export const SEASON_PCT = 15;

export interface CropDef {
  id: string; name: string; icon: string;
  minutes: number; seed: number; price: number; xp: number;
  /** Tỷ lệ rơi 1 Bụi Mây mỗi lần thu hoạch, tăng theo thời gian trồng. */
  dust: number;
  level: number; tier: number;
  group: CropGroup;
  /** Mùa cây đúng vụ, bán đắt hơn. */
  season?: number;
}
/** Đặc tính theo hoàn cảnh: ngày, đêm, mưa, nắng, mùa, đúng nhóm cây, chậu bên cạnh. */
export type Knack = 'day' | 'night' | 'rain' | 'sun' | 'season' | 'group' | 'near';
export interface PotDef {
  id: string; name: string; rarity: Rarity;
  /** Nhóm cây hợp với chậu; chậu Thần Thoại hợp mọi nhóm. */
  group?: CropGroup;
  knack?: Knack; season?: number;
  power?: 'rainbow' | 'wings' | 'eggs';
  story: string;
  /** Gợi ý hiện ở bộ sưu tập khi mẫu hiếm còn là bóng đen. */
  hint?: string;
}
export interface TierDef { name: string; level: number; gold: number }

export const CROPS: CropDef[] = [
  { id: 'carrot', name: 'Cà rốt', icon: '🥕', minutes: 0.5, seed: 3, price: 4, xp: 1, dust: 0.002, level: 1, tier: 1, group: 'R', season: 3 },
  { id: 'strawberry', name: 'Dâu', icon: '🍓', minutes: 4, seed: 5, price: 12, xp: 8, dust: 0.03, level: 2, tier: 1, group: 'Q', season: 0 },
  { id: 'sunflower', name: 'Hướng dương', icon: '🌻', minutes: 20, seed: 16, price: 52, xp: 33, dust: 0.12, level: 3, tier: 1, group: 'H', season: 1 },
  { id: 'pumpkin', name: 'Bí ngô', icon: '🎃', minutes: 60, seed: 30, price: 115, xp: 80, dust: 0.35, level: 3, tier: 2, group: 'R', season: 2 },
  { id: 'spinach', name: 'Rau muống', icon: '🥬', minutes: 10, seed: 9, price: 22, xp: 14, dust: 0.08, level: 3, tier: 2, group: 'R' },
  { id: 'grape', name: 'Nho', icon: '🍇', minutes: 240, seed: 70, price: 285, xp: 190, dust: 1, level: 4, tier: 2, group: 'Q', season: 2 },
  { id: 'moonflower', name: 'Hoa trăng', icon: '🌸', minutes: 480, seed: 120, price: 470, xp: 300, dust: 1, level: 5, tier: 3, group: 'H' },
  { id: 'sweetpotato', name: 'Khoai lang', icon: '🍠', minutes: 90, seed: 42, price: 147, xp: 100, dust: 0.49, level: 5, tier: 3, group: 'L', season: 3 },
  { id: 'tulip', name: 'Tulip', icon: '🌷', minutes: 20, seed: 20, price: 65, xp: 42, dust: 0.14, level: 6, tier: 3, group: 'H', season: 0 },
  { id: 'daisy', name: 'Cúc họa mi', icon: '🌼', minutes: 50, seed: 40, price: 145, xp: 96, dust: 0.34, level: 8, tier: 4, group: 'H', season: 2 },
  { id: 'rice', name: 'Lúa nước', icon: '🌾', minutes: 180, seed: 75, price: 235, xp: 145, dust: 0.89, level: 8, tier: 4, group: 'L', season: 2 },
  { id: 'lavender', name: 'Oải hương', icon: '🪻', minutes: 150, seed: 80, price: 310, xp: 205, dust: 0.9, level: 11, tier: 5, group: 'D' },
  { id: 'chili', name: 'Ớt', icon: '🌶️', minutes: 40, seed: 38, price: 96, xp: 54, dust: 0.25, level: 11, tier: 5, group: 'D', season: 2 },
  { id: 'rose', name: 'Hoa hồng', icon: '🌹', minutes: 300, seed: 135, price: 520, xp: 340, dust: 1, level: 14, tier: 6, group: 'H', season: 3 },
  { id: 'kumquat', name: 'Quất', icon: '🍊', minutes: 240, seed: 85, price: 360, xp: 245, dust: 1, level: 14, tier: 6, group: 'Q', season: 0 },
  { id: 'hydrangea', name: 'Cẩm tú cầu', icon: '💠', minutes: 600, seed: 205, price: 900, xp: 590, dust: 1, level: 17, tier: 7, group: 'H', season: 1 },
  { id: 'ginger', name: 'Gừng', icon: '🫚', minutes: 120, seed: 70, price: 230, xp: 145, dust: 0.63, level: 17, tier: 7, group: 'D', season: 3 },
  { id: 'lotus', name: 'Sen hồng', icon: '🪷', minutes: 35, seed: 55, price: 152, xp: 86, dust: 0.25, level: 20, tier: 8, group: 'H', season: 1 },
  { id: 'mushroom', name: 'Nấm rơm', icon: '🍄', minutes: 25, seed: 32, price: 86, xp: 50, dust: 0.17, level: 20, tier: 8, group: 'R', season: 1 },
  { id: 'tomato', name: 'Cà chua', icon: '🍅', minutes: 30, seed: 45, price: 135, xp: 79, dust: 0.21, level: 23, tier: 9, group: 'R', season: 3 },
  { id: 'apricot', name: 'Hoa mai', icon: '🌼', minutes: 360, seed: 140, price: 600, xp: 400, dust: 1, level: 23, tier: 9, group: 'H', season: 0 },
  { id: 'corn', name: 'Ngô', icon: '🌽', minutes: 90, seed: 90, price: 295, xp: 180, dust: 0.6, level: 26, tier: 10, group: 'L', season: 2 },
  { id: 'tea', name: 'Chè', icon: '🍵', minutes: 75, seed: 60, price: 200, xp: 125, dust: 0.42, level: 26, tier: 10, group: 'C', season: 0 },
  { id: 'bush-violet', name: 'Bụi hoa tím', icon: '🟣', minutes: 120, seed: 135, price: 400, xp: 240, dust: 0.78, level: 29, tier: 11, group: 'H' },
  { id: 'peachblossom', name: 'Hoa đào', icon: '🌸', minutes: 360, seed: 155, price: 690, xp: 460, dust: 1, level: 29, tier: 11, group: 'H', season: 0 },
  { id: 'peony', name: 'Mẫu đơn', icon: '🌸', minutes: 180, seed: 140, price: 530, xp: 340, dust: 1, level: 32, tier: 12, group: 'H', season: 0 },
  { id: 'passionfruit', name: 'Chanh dây', icon: '🟣', minutes: 100, seed: 80, price: 310, xp: 200, dust: 0.54, level: 32, tier: 12, group: 'Q', season: 1 },
  { id: 'blueberry', name: 'Việt quất', icon: '🫐', minutes: 40, seed: 65, price: 205, xp: 125, dust: 0.29, level: 35, tier: 13, group: 'Q' },
  { id: 'coffee', name: 'Cà phê', icon: '☕', minutes: 300, seed: 150, price: 635, xp: 420, dust: 1, level: 35, tier: 13, group: 'C', season: 3 },
  { id: 'bush-rose', name: 'Bụi hồng leo', icon: '🌹', minutes: 240, seed: 215, price: 755, xp: 470, dust: 1, level: 38, tier: 14, group: 'H' },
  { id: 'buckwheat', name: 'Tam giác mạch', icon: '🌸', minutes: 60, seed: 65, price: 235, xp: 150, dust: 0.35, level: 41, tier: 15, group: 'H', season: 2 },
  { id: 'mango', name: 'Xoài', icon: '🥭', minutes: 240, seed: 145, price: 715, xp: 475, dust: 1, level: 44, tier: 16, group: 'Q', season: 1 },
  { id: 'watermelon', name: 'Dưa hấu', icon: '🍉', minutes: 420, seed: 220, price: 1140, xp: 760, dust: 1, level: 47, tier: 17, group: 'Q', season: 1 },
  { id: 'orchid', name: 'Lan hồ điệp', icon: '🌺', minutes: 150, seed: 190, price: 630, xp: 380, dust: 0.9, level: 50, tier: 18, group: 'H', season: 0 },
  { id: 'sesbania', name: 'Điên điển', icon: '🌼', minutes: 45, seed: 80, price: 240, xp: 150, dust: 0.27, level: 53, tier: 19, group: 'H', season: 2 },
  { id: 'bush-meadow', name: 'Bụi hoa đồng', icon: '💐', minutes: 600, seed: 340, price: 1610, xp: 1050, dust: 1, level: 56, tier: 20, group: 'H' },
  { id: 'lychee', name: 'Vải', icon: '🔴', minutes: 180, seed: 180, price: 675, xp: 430, dust: 0.89, level: 59, tier: 21, group: 'Q', season: 1 },
  { id: 'bougainvillea', name: 'Hoa giấy', icon: '🌺', minutes: 60, seed: 135, price: 390, xp: 230, dust: 0.44, level: 62, tier: 22, group: 'H', season: 1 },
  { id: 'artichoke', name: 'Atiso', icon: '🥬', minutes: 150, seed: 170, price: 650, xp: 415, dust: 0.76, level: 65, tier: 23, group: 'D', season: 3 },
  { id: 'pomelo', name: 'Bưởi', icon: '🍈', minutes: 360, seed: 260, price: 1020, xp: 645, dust: 1, level: 68, tier: 24, group: 'Q', season: 2 },
  { id: 'bush-cosmos', name: 'Bụi cánh bướm', icon: '🌸', minutes: 90, seed: 225, price: 605, xp: 350, dust: 0.7, level: 71, tier: 25, group: 'H', season: 2 },
  { id: 'flamboyant', name: 'Hoa phượng', icon: '🌺', minutes: 120, seed: 155, price: 555, xp: 355, dust: 0.63, level: 74, tier: 26, group: 'H', season: 1 },
  { id: 'pineapple', name: 'Dứa', icon: '🍍', minutes: 210, seed: 310, price: 1080, xp: 660, dust: 1, level: 80, tier: 28, group: 'Q', season: 1 },
  { id: 'jackfruit', name: 'Mít', icon: '🍈', minutes: 480, seed: 370, price: 1540, xp: 970, dust: 1, level: 83, tier: 29, group: 'Q', season: 1 },
  { id: 'bush-hydrangea', name: 'Bụi tú cầu', icon: '🔵', minutes: 360, seed: 510, price: 1740, xp: 1050, dust: 1, level: 86, tier: 30, group: 'H' },
  { id: 'bauhinia', name: 'Hoa ban', icon: '🌸', minutes: 90, seed: 145, price: 545, xp: 355, dust: 0.49, level: 92, tier: 32, group: 'H', season: 0 },
  { id: 'chrysanthemum', name: 'Cúc mâm xôi', icon: '🏵️', minutes: 120, seed: 300, price: 910, xp: 530, dust: 0.78, level: 101, tier: 35, group: 'H', season: 0 },
  { id: 'staranise', name: 'Hoa hồi', icon: '⭐', minutes: 300, seed: 305, price: 1280, xp: 830, dust: 1, level: 104, tier: 36, group: 'D', season: 2 },
  { id: 'bush-daisy', name: 'Bụi cúc vàng', icon: '🌼', minutes: 720, seed: 780, price: 3230, xp: 2000, dust: 1, level: 116, tier: 40, group: 'H', season: 3 },
  { id: 'durian', name: 'Sầu riêng', icon: '🍈', minutes: 600, seed: 595, price: 2305, xp: 1405, dust: 1, level: 122, tier: 42, group: 'Q', season: 1 },
  { id: 'dragonfruit', name: 'Thanh long', icon: '🐉', minutes: 300, seed: 540, price: 1960, xp: 1200, dust: 1, level: 131, tier: 45, group: 'Q', season: 1 },
  { id: 'crystal', name: 'Hoa pha lê', icon: '💎', minutes: 480, seed: 710, price: 2960, xp: 1850, dust: 1, level: 146, tier: 50, group: 'H' },
  { id: 'ginseng', name: 'Sâm Ngọc Linh', icon: '🌿', minutes: 720, seed: 900, price: 3760, xp: 2305, dust: 1, level: 161, tier: 55, group: 'D', season: 3 },
  { id: 'starflower', name: 'Hoa sao băng', icon: '🌠', minutes: 720, seed: 1000, price: 5200, xp: 3300, dust: 1, level: 176, tier: 60, group: 'H' },
];

export const POTS: PotDef[] = [
  { id: 'clay', name: 'Đất Nung', rarity: 0, group: 'R', story: 'Đất đỏ nặn tay, nung trong lò rơm sau vụ gặt.' },
  { id: 'porcelain', name: 'Sứ Trắng', rarity: 0, group: 'H', story: 'Màu men trắng tinh, để hoa tự lên tiếng.' },
  { id: 'pine', name: 'Gỗ Thông', rarity: 0, group: 'L', story: 'Gỗ thông thơm mùi nắng trên đồi.' },
  { id: 'pebble', name: 'Đá Cuội', rarity: 0, group: 'D', story: 'Những viên cuội tròn nhặt bên suối.' },
  { id: 'slate', name: 'Gốm Khói', rarity: 0, group: 'C', story: 'Gốm ủ khói, màu xám như trời sắp mưa.' },
  { id: 'bamboo', name: 'Tre Đan', rarity: 0, group: 'R', story: 'Giỏ tre của làng nghề đan lát.' },
  { id: 'jar', name: 'Lu Sành', rarity: 0, group: 'Q', story: 'Lu nước mưa đặt trước hiên nhà.' },
  { id: 'coconut', name: 'Gáo Dừa', rarity: 0, group: 'D', story: 'Gáo dừa múc nước xứ Bến Tre.' },
  { id: 'terrazzo', name: 'Đá Mài', rarity: 0, group: 'C', story: 'Nền đá mài mát lạnh của những căn nhà xưa.' },
  { id: 'indigo', name: 'Men Lam', rarity: 1, group: 'H', knack: 'day', story: 'Nét vẽ xanh lam trên nền men trắng.' },
  { id: 'celadon', name: 'Men Ngọc', rarity: 1, group: 'R', knack: 'rain', story: 'Màu men xanh như lá non sau mưa.' },
  { id: 'peach', name: 'Đào Phai', rarity: 1, group: 'H', knack: 'season', season: 0, story: 'Cành đào nở trước hiên ngày Tết.' },
  { id: 'waterwheel', name: 'Guồng Nước', rarity: 1, group: 'L', knack: 'rain', story: 'Guồng nước đưa suối lên ruộng ở Tây Bắc.' },
  { id: 'koi', name: 'Sen Cá Chép', rarity: 1, group: 'L', knack: 'rain', story: 'Cá chép lội dưới lá sen trong ao làng.' },
  { id: 'sapa', name: 'Sương Sa Pa', rarity: 1, group: 'C', knack: 'season', season: 3, story: 'Sương sớm đọng trên bậc thang mùa lạnh.' },
  { id: 'leafhat', name: 'Nón Lá', rarity: 1, group: 'L', knack: 'sun', story: 'Chiếc nón che nắng che mưa.' },
  { id: 'crackle', name: 'Men Rạn', rarity: 1, group: 'D', knack: 'group', story: 'Vết rạn nhỏ như mạng nhện trong men cổ.' },
  { id: 'brocade', name: 'Thổ Cẩm', rarity: 1, group: 'R', knack: 'group', story: 'Hoa văn dệt tay của các dân tộc vùng cao.' },
  { id: 'coracle', name: 'Thuyền Thúng', rarity: 1, group: 'Q', knack: 'sun', story: 'Thuyền tròn chòng chành trên biển miền Trung.' },
  { id: 'mint', name: 'Bạc Hà', rarity: 1, group: 'D', knack: 'rain', story: 'Mát như lá bạc hà vò trên tay.' },
  { id: 'gear', name: 'Bánh Răng', rarity: 1, group: 'C', knack: 'day', story: 'Vỏ đồng của một chiếc máy cũ, quay hết ca thì về làm chậu.' },
  { id: 'aquarium', name: 'Bể Cá', rarity: 1, group: 'H', knack: 'group', story: 'Đàn cá nhỏ bơi quanh gốc cây cả ngày không chán.' },
  { id: 'frost', name: 'Băng Giá', rarity: 1, group: 'Q', knack: 'season', season: 3, story: 'Lớp băng chẳng chịu tan, kể cả giữa trưa hè.' },
  { id: 'coral', name: 'Hoa Rừng', rarity: 2, group: 'H', knack: 'day', story: 'Hoa rừng cài lên thổ cẩm.' },
  { id: 'nacre', name: 'Khảm Xà Cừ', rarity: 2, group: 'H', knack: 'night', story: 'Vỏ trai óng ánh khảm trên gỗ.' },
  { id: 'drum', name: 'Trống Đồng', rarity: 2, group: 'L', knack: 'near', story: 'Hoa văn mặt trời và chim bay của người Đông Sơn.' },
  { id: 'amethyst', name: 'Động Thạch Nhũ', rarity: 2, group: 'D', knack: 'night', story: 'Hang đá triệu năm lấp lánh dưới lòng núi.' },
  { id: 'dragon', name: 'Rồng Ngọc', rarity: 2, group: 'D', knack: 'rain', story: 'Rồng uốn thân mềm như sóng.' },
  { id: 'flambe', name: 'Hỏa Biến', rarity: 2, group: 'D', knack: 'sun', story: 'Men đổi màu trong lửa, không chiếc nào giống chiếc nào.' },
  { id: 'mooncake', name: 'Bánh Trung Thu', rarity: 2, group: 'Q', knack: 'season', season: 2, story: 'Đêm rằm phá cỗ dưới trăng.' },
  { id: 'woodblock', name: 'Tranh Đông Hồ', rarity: 2, group: 'R', knack: 'group', story: 'Đàn gà, đàn lợn in trên giấy điệp.' },
  { id: 'chudau', name: 'Gốm Chu Đậu', rarity: 2, group: 'H', knack: 'near', story: 'Dòng gốm cổ từng theo tàu buôn đi khắp biển.' },
  { id: 'lacquer', name: 'Sơn Mài', rarity: 2, group: 'C', knack: 'group', story: 'Lớp sơn mài nhẵn bóng dát vàng và vỏ trứng.' },
  { id: 'puppet', name: 'Rối Nước', rarity: 2, group: 'Q', knack: 'rain', story: 'Chú Tễu mở màn trên mặt ao làng.' },
  { id: 'dewglass', name: 'Sương Thủy Tinh', rarity: 2, group: 'H', knack: 'day', story: 'Mỗi mặt kính giữ một giọt sương sớm.' },
  { id: 'bronze', name: 'Đồng Cổ', rarity: 2, group: 'R', knack: 'near', story: 'Chiếc chậu quý từng đứng giữa sân một ngôi nhà lớn.' },
  { id: 'lava', name: 'Dung Nham', rarity: 2, group: 'D', knack: 'sun', story: 'Đá núi lửa còn ấm, rễ cây rất thích.' },
  { id: 'candy', name: 'Bánh Kẹo', rarity: 2, group: 'Q', knack: 'season', season: 0, story: 'Bánh kem phủ đường hồng. Đừng cắn, bên trong là đất.' },
  { id: 'starlamp', name: 'Đèn Ông Sao', rarity: 3, group: 'Q', knack: 'night', story: 'Trẻ con rước đèn khắp ngõ.', hint: 'Đêm rằm, cả ngõ cùng cầm nó đi một vòng.' },
  { id: 'stump', name: 'Gốc Đa Làng', rarity: 3, group: 'L', knack: 'near', story: 'Gốc đa đầu làng, nơi ai đi xa cũng nhớ.', hint: 'Đứng ở đầu làng từ trước khi có làng.' },
  { id: 'tripods', name: 'Cửu Đỉnh', rarity: 3, group: 'C', knack: 'group', story: 'Mỗi chiếc đỉnh Huế chạm cảnh sông núi, cây cỏ.', hint: 'Ba chân đứng vững, mang cả sông núi trên mình.' },
  { id: 'hoian', name: 'Đèn Lồng Hội An', rarity: 3, group: 'H', knack: 'night', story: 'Phố cổ lên đèn bên sông Hoài.', hint: 'Đến từ một phố nhỏ bên sông, đêm nào cũng lên đèn.' },
  { id: 'giong', name: 'Tre Thánh Gióng', rarity: 3, group: 'L', knack: 'sun', story: 'Bụi tre ngà theo chân người anh hùng làng Gióng.', hint: 'Vàng óng vì từng đi qua lửa.' },
  { id: 'pavilion', name: 'Khuê Văn Các', rarity: 3, group: 'D', knack: 'day', story: 'Gác sao Khuê, nơi ánh sáng đi qua ô cửa tròn.', hint: 'Có một ô cửa tròn để ngôi sao soi qua.' },
  { id: 'halong', name: 'Vịnh Hạ Long', rarity: 3, group: 'Q', knack: 'season', season: 1, story: 'Ngàn đảo đá mọc lên giữa làn nước xanh.', hint: 'Giữ cả một vùng biển đảo trong lòng chậu.' },
  { id: 'crescent', name: 'Sao Đêm', rarity: 3, group: 'H', knack: 'night', story: 'Một mảnh trời khuya viền vàng.', hint: 'Giữ một mảnh trời khuya trong lòng chậu.' },
  { id: 'cauldron', name: 'Vạc Phù Thủy', rarity: 3, group: 'D', knack: 'rain', story: 'Món canh nào nấu trong vạc này cũng có vị lạ.', hint: 'Lúc nào cũng sôi, dù không ai nhóm bếp.' },
  { id: 'neon', name: 'Neon', rarity: 3, group: 'H', knack: 'night', story: 'Ánh đèn của một thành phố rất xa.', hint: 'Đến từ một thành phố không bao giờ tắt đèn.' },
  { id: 'rainbow', name: 'Cầu Vồng', rarity: 4, power: 'rainbow', story: 'Cầu vồng bắc qua đồng lúa sau mưa.', hint: 'Hai Huyền Thoại gặp nhau sau cơn mưa.' },
  { id: 'lacbird', name: 'Cánh Chim Lạc', rarity: 4, power: 'wings', story: 'Chim Lạc sải cánh trên mặt trống đồng.', hint: 'Bay ra từ mặt trống, khi hai Huyền Thoại hòa làm một.' },
  { id: 'dragonfairy', name: 'Rồng Tiên', rarity: 4, power: 'eggs', story: 'Cha Rồng, mẹ Tiên và bọc trăm trứng.', hint: 'Một chiếc bọc ngủ yên, chờ người chăm đủ trăm lần.' },
  { id: 'angel', name: 'Cánh Thiên Thần', rarity: 4, power: 'wings', story: 'Đôi cánh trắng nâng chiếc cúp vàng.', hint: 'Tìm đến người có bộ sưu tập gần trọn vẹn.' },
];

/**
 * Sức mạnh theo độ hiếm: `bonus` cơ hội thu gấp đôi, `fast` % thời gian cây chín được giảm, `dust` % cơ hội Bụi Mây tăng thêm,
 * `luck` % so với tỷ lệ đột biến thường, `fit` % giờ được giảm khi trồng đúng nhóm cây.
 */
export const RARITIES = [
  { name: 'Thường', color: '#6f7d86', bonus: 0, fast: 0, fit: 3, dust: 0, luck: 100, recycle: 1 },
  { name: 'Hiếm', color: '#2f7fc4', bonus: 0.05, fast: 4, fit: 5, dust: 0, luck: 100, recycle: 4 },
  { name: 'Sử Thi', color: '#8d53c9', bonus: 0.1, fast: 8, fit: 8, dust: 25, luck: 100, recycle: 12 },
  { name: 'Huyền Thoại', color: '#c26a12', bonus: 0.2, fast: 12, fit: 12, dust: 50, luck: 150, recycle: 30 },
  { name: 'Thần Thoại', color: '#c93a7c', bonus: 0.3, fast: 18, fit: 12, dust: 100, luck: 200, recycle: 80 },
];
/** Mọi thứ giảm giờ cộng lại không vượt quá từng này phần trăm giờ gốc của cây. Riêng ba món tăng tốc trừ đúng như ghi, không tính vào trần. */
export const CUT_CAP = 50;
/** Đặc tính riêng của chậu: chỉ có tác dụng khi đúng hoàn cảnh. `pct` là phần trăm. */
export const KNACKS: Record<Knack, { icon: string; pct: number; when: string; text: string }> = {
  day: { icon: '☀️', pct: 15, when: 'Ban ngày', text: 'thêm 15% cơ hội thu gấp đôi' },
  night: { icon: '🌙', pct: 15, when: 'Ban đêm', text: 'thêm 15% cơ hội thu gấp đôi' },
  rain: { icon: '🌧️', pct: 20, when: 'Trời mưa và lúc mưa vừa tạnh', text: 'thêm 20% cơ hội Bụi Mây' },
  sun: { icon: '🔆', pct: 20, when: 'Trời nắng ấm', text: 'thêm 20% cơ hội Bụi Mây' },
  season: { icon: '🍃', pct: 20, when: 'Mùa', text: 'thêm 20% cơ hội đột biến' },
  group: { icon: '💰', pct: 10, when: 'Trồng đúng nhóm cây', text: 'bán đắt hơn 10%, tiền chênh nhận ngay khi hái' },
  near: { icon: '🤝', pct: 5, when: 'Luôn có', text: 'hai chậu bên cạnh thêm 5% cơ hội thu gấp đôi' },
};
/** Cánh Chim Lạc và Cánh Thiên Thần làm các chậu khác cùng tầng chín nhanh thêm từng này phần trăm. Nhiều chậu không cộng dồn. */
export const WINGS_PCT = 10;
/** Phép riêng, chỉ chậu Thần Thoại có. */
export const POWERS = {
  eggs: { name: 'Trăm trứng', text: 'Cứ 100 lần bạn hái cây từ chậu này thì nở một quả trứng ngọc, tặng một vé ước vòng Kim Cương.' },
  rainbow: { name: 'Cầu vồng sau mưa', text: 'Cây đột biến từ chậu này luôn là bản Cầu Vồng, bán giá gấp 25 lần.' },
  wings: { name: 'Đôi cánh che chở', text: `Trồng xong là cây được tưới ngay. Các chậu khác cùng tầng chín nhanh thêm ${WINGS_PCT}%.` },
};

/** Số lần hái từ chậu Rồng Tiên để nở một quả trứng. */
export const EGG_EVERY = 100;

/** Cứ 10 tầng là một vùng mây. */
export const REGIONS = ['Mây Sớm', 'Mây Chiều', 'Mây Đêm', 'Mây Cầu Vồng', 'Mây Tuyết', 'Mây Sấm', 'Mây Lửa', 'Mây Ngọc', 'Mây Sao', 'Thiên Đỉnh'];
export const TIER_COUNT = 100;
/** Làm tròn hai, ba chữ số đầu cho dễ đọc. */
const nice = (n: number) => { const k = 10 ** Math.max(0, Math.floor(Math.log10(n)) - (n < 1e6 ? 1 : 2)); return Math.round(n / k) * k; };
export const TIERS: TierDef[] = Array.from({ length: TIER_COUNT }, (_, i) => ({
  name: REGIONS[Math.floor(i / 10)], level: tierLevel(i), gold: [0, 200, 800, 3000, 11000][i] ?? nice(300 * i ** 3),
}));
/** Hai tầng đầu mở ngay trong buổi chơi đầu, sau đó cứ 3 cấp một tầng. */
function tierLevel(i: number) { return [1, 3, 5][i] ?? 3 * i - 1; }
export const SLOTS_PER_TIER = 8;

/** Phần tử i là lần nâng từ +i lên +(i+1) bằng Gold và Bụi Mây. */
export const ENHANCE = [
  { rate: 1, gold: 50, dust: 1 },
  { rate: 0.95, gold: 100, dust: 2 },
  { rate: 0.9, gold: 200, dust: 3 },
  { rate: 0.85, gold: 350, dust: 4 },
  { rate: 0.78, gold: 600, dust: 6 },
  { rate: 0.7, gold: 900, dust: 8 },
  { rate: 0.62, gold: 1400, dust: 11 },
  { rate: 0.54, gold: 2100, dust: 15 },
  { rate: 0.46, gold: 3000, dust: 20 },
  { rate: 0.38, gold: 4300, dust: 27 },
  { rate: 0.32, gold: 6100, dust: 36 },
  { rate: 0.26, gold: 8300, dust: 48 },
  { rate: 0.2, gold: 11000, dust: 64 },
  { rate: 0.16, gold: 14500, dust: 85 },
  { rate: 0.12, gold: 18000, dust: 110 },
  { rate: 0.08, gold: 22000, dust: 140 },
];
export const MAX_PLUS = ENHANCE.length;
/** Phí bảo vệ một lần đập, gấp từng này lần giá Gold của cấp đó. Có bảo vệ thì trượt vẫn giữ nguyên cấp. */
export const PROTECT = 2;
/** Đập trượt thì rớt xa nhất chừng này cấp; +6 rớt ngẫu nhiên về +1 đến +6. */
export const DROP = 5;
/** Thuộc tính chọn được từ +14. Phần tử là phần trăm ở +14, +15, +16. */
export type TraitId = 'golden' | 'aroma' | 'spirit';
export const TRAITS: Record<TraitId, { name: string; icon: string; text: string; pct: number[] }> = {
  golden: { name: 'Mùa vàng', icon: '🌾', text: 'cơ hội thu gấp ba', pct: [4, 7, 12] },
  aroma: { name: 'Hương xa', icon: '🌬️', text: 'nông sản từ chậu này bán đắt hơn, tiền chênh nhận ngay khi hái', pct: [10, 18, 30] },
  spirit: { name: 'Linh khí', icon: '🔮', text: 'cơ hội đột biến tăng thêm', pct: [25, 50, 100] },
};
export const TRAIT_FROM = 14;
/** Bụi Mây để đổi thuộc tính. Lần chọn đầu miễn phí. */
export const TRAIT_COST = 150;
export const PLUS_BONUS = 0.05;

/**
 * Đập bằng phôi: tỷ lệ = tổng giá phôi / (giá cần của cấp × hệ số độ hiếm chậu chính), không vượt quá trần của cấp.
 * Giá gốc bám theo số Gold để ghép ra chậu đó, cộng thêm phần thưởng cho chậu hiếm.
 * Giá phôi = giá gốc theo độ hiếm + keepPct% tổng giá cần của các cấp đã lên. Số nguyên để client và server ra y hệt nhau.
 */
export const FORGE = {
  maxFodder: 3,
  need: [150, 163, 270, 480, 825, 1425, 2550, 4350, 7500, 12750, 21750, 36750, 63000, 106500, 180000, 300000],
  cap: [1, 0.98, 0.96, 0.94, 0.92, 0.9, 0.86, 0.82, 0.78, 0.74, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45],
  price: [150, 750, 3500, 18000, 100000],
  rarityPct: [100, 125, 150, 200, 250],
  keepPct: 80,
  /** Phôi kém chậu chính 0, 1, 2, 3 bậc thì giá trị còn từng này phần trăm. */
  lowPct: [100, 60, 40, 20],
};

export const FUSE_FEE = [100, 500, 4000, 30000];
/** Tỷ lệ lên bậc theo độ hiếm của hai chậu đem ghép: cùng mẫu và khác mẫu. */
export const FUSE_UP = { twin: [1, 1, 0.6, 0.1], mixed: [0.4, 0.4, 0.25, 0.04] };
/** Ghép Huyền Thoại trượt nhiều lần thì lần thứ này chắc chắn ra Thần Thoại. */
export const FUSE_SURE = 20;
export const FUSE_DUST_REFUND = 0.5;

export const WATER_CUT = 0.1;
export const COMMON_POT_PRICE = 60;
/** Người mới nhận sẵn từng này mẫu chậu Thường đầu danh sách. */
export const STARTER_POTS = 4;
/** Đủ để đập và ghép chậu ngay trong vài phút đầu. */
export const START_GOLD = 200;
/** Tặng sẵn vài Bụi Mây để người chơi thử đập chậu sớm. */
export const START_DUST = 3;
/** Kim Cương cho ba lượt quay đầu tiên. */
export const START_GEMS = 30;
/** Mỗi tầng mới mở được tặng từng này Kim Cương. */
export const TIER_GEMS = 5;
/** Hai chậu trùng mẫu trong kho để người chơi ghép thử sớm. */
export const START_SPARES = ['clay', 'clay'];
/** Riêng bản offline: thời gian chạy nhanh để thấy cả vòng lặp trong một buổi chơi thử. */
export const DEFAULT_SPEED = 10;

// ---- Đơn hàng Mây ----
export const ORDERS = {
  count: 3,
  /** Phút chờ khách mới sau khi giao xong, và sau khi bỏ đơn. */
  waitDelivered: 5, waitDiscarded: 10,
  /** Mỗi loại cần từ min đến max nông sản; cây càng lâu thì cần càng ít. */
  min: 3, max: 12,
  sizes: [{ minutes: 5, max: 10 }, { minutes: 60, max: 7 }, { minutes: 1e9, max: 4 }],
  /** Chỉ hỏi mấy loại cây mở gần đây nhất. */
  recentCrops: 4,
  twoCropsRate: 0.4,
  /** Cứ thêm từng này tầng thì mỗi đơn đặt nhiều thêm một lần nữa, để đơn không bị nhỏ so với vườn lớn. */
  growTiers: 4,
  /** XP thưởng, tính theo % XP của số nông sản đã giao. */
  xpPct: 20,
  /** Đơn đặc biệt, mỗi ngày một đơn. */
  special: { extra: 2, pct: 20, dust: 5, gems: 3 },
  /** Cứ từng này đơn giao xong thì được một Nước phù sa. */
  siltEvery: 4,
};

/** Giá trị vườn càng cao thì khách trả càng nhiều (pct cộng thêm so với giá gốc) và đặt đơn càng lớn. */
export const VALUE_TIERS = [
  { name: 'Vườn nhỏ', value: 0, pct: 30 },
  { name: 'Vườn xinh', value: 3_000, pct: 35 },
  { name: 'Vườn đẹp', value: 15_000, pct: 40 },
  { name: 'Vườn nổi tiếng', value: 60_000, pct: 45 },
  { name: 'Vườn huyền thoại', value: 200_000, pct: 50 },
  { name: 'Vườn thần tiên', value: 1_000_000, pct: 55 },
  { name: 'Vườn thiên giới', value: 10_000_000, pct: 60 },
];
export const POT_VALUES = [60, 200, 900, 4000, 15000];

export interface DecorDef { id: string; name: string; price: number; tier: number }
/** Mỗi món có chỗ riêng cạnh tên tầng. Các bụi hoa giờ là cây trồng. */
export const DECOR: DecorDef[] = [
  { id: 'orange', name: 'Cây Cam', price: 2000, tier: 1 },
  { id: 'apple', name: 'Cây Táo', price: 8000, tier: 2 },
  { id: 'sakura', name: 'Cây Anh Đào', price: 20000, tier: 3 },
];

/** Vật phẩm trong túi. */
export type BagId = 'goldTicket' | 'gemTicket' | 'compost' | 'silt' | 'sundial';
export type Bag = Partial<Record<BagId, number>>;
/** Việc được đếm trong ngày. */
export type QuestKind = 'harvest' | 'water' | 'deliver' | 'greet' | 'enhance' | 'fuse';
export interface QuestDef { id: string; kind: QuestKind; name: string; goal: number; gold: number; dust: number; gems?: number; pot?: Rarity; bag?: Bag }
/** Mỗi ngày lấy một nhiệm vụ ở mỗi nhóm, xoay vòng theo ngày. Gold thưởng nhân với số tầng; `pot` là độ hiếm của chậu được tặng. */
export const QUESTS: QuestDef[][] = [
  [
    { id: 'harvest', kind: 'harvest', name: 'Thu hoạch 10 cây', goal: 10, gold: 50, dust: 2, bag: { compost: 1 } },
    { id: 'water', kind: 'water', name: 'Tưới 12 cây', goal: 12, gold: 50, dust: 2, bag: { compost: 1 } },
    { id: 'harvest25', kind: 'harvest', name: 'Thu hoạch 25 cây', goal: 25, gold: 90, dust: 3, bag: { compost: 1 } },
  ],
  [
    { id: 'deliver', kind: 'deliver', name: 'Giao 3 đơn hàng', goal: 3, gold: 100, dust: 3, gems: 3 },
    { id: 'greet', kind: 'greet', name: 'Bán hàng cho 30 khách', goal: 30, gold: 100, dust: 3, gems: 3 },
    { id: 'deliver5', kind: 'deliver', name: 'Giao 5 đơn hàng', goal: 5, gold: 160, dust: 4, gems: 5 },
    { id: 'deliver4', kind: 'deliver', name: 'Giao 4 đơn hàng', goal: 4, gold: 130, dust: 3, gems: 4 },
  ],
  [
    { id: 'enhance', kind: 'enhance', name: 'Đập chậu 3 lần', goal: 3, gold: 0, dust: 0, bag: { goldTicket: 3 } },
    { id: 'fuse', kind: 'fuse', name: 'Ghép chậu 1 lần', goal: 1, gold: 0, dust: 0, bag: { goldTicket: 3 } },
    { id: 'enhance5', kind: 'enhance', name: 'Đập chậu 5 lần', goal: 5, gold: 0, dust: 2, bag: { goldTicket: 3 } },
  ],
];

// ---- Quầy chậu mỗi ngày ----
/** Giá một chậu theo độ hiếm. Thần Thoại không bán. */
export const RACK_PRICE = [60, 400, 2500, 20000];
/** Ba chỗ trên quầy: độ hiếm thấp, độ hiếm cao, và tỷ lệ ra độ hiếm cao. */
export const RACK: [low: Rarity, high: Rarity, rate: number][] = [[0, 1, 0.5], [1, 1, 0], [1, 1, 0]];

// ---- Điểm danh ----
export interface Prize { gold: number; dust: number; gems?: number; pot?: Rarity; bag?: Bag }
/** Bảy ngày một vòng. Nghỉ vài hôm vẫn điểm danh tiếp, không mất lượt. Gold nhân với số tầng. */
export const CHECKIN: Prize[] = [
  { gold: 40, dust: 0, gems: 5 }, { gold: 0, dust: 3, bag: { silt: 1 } }, { gold: 80, dust: 0, gems: 10 }, { gold: 0, dust: 0, pot: 1 },
  { gold: 120, dust: 0, gems: 15 }, { gold: 0, dust: 8, bag: { silt: 1 } }, { gold: 0, dust: 5, gems: 30, pot: 2 },
];

// ---- Đột biến, thành thạo ----
/** Mỗi lần thu hoạch có thể được thêm một bản đột biến. Bán giá gấp `times` lần, hoặc đem trưng ở Tiệm Mây. */
export const MUTANTS = [
  { id: 'rainbow', name: 'Cầu Vồng', rate: 0.003, times: 25, beauty: 60 },
  { id: 'gold', name: 'Vàng', rate: 0.012, times: 6, beauty: 20 },
] as const;
/** Số lần thu hoạch một loại cây để đạt từng sao; mỗi sao giảm từng này phần trăm thời gian trồng. */
export const STARS = [20, 100, 400, 1500, 5000];
export const STAR_CUT = 2;

// ---- Sự kiện ngắn ----
/** Mỗi khung `every` phút có một sự kiện kéo dài `lasts` phút, giờ bắt đầu và loại tính từ số thứ tự khung nên ai cũng gặp cùng lúc. */
export const EVENTS = { every: 120, lasts: 45, perDay: 3, kinds: ['meteor', 'rainbow', 'butterfly'], dust: 4, gold: 60 } as const;

// ---- Tiệm Mây (tầng 0) ----
export const SHOP = {
  stands: 3, shelves: 4,
  /** Giá mở thêm từng bệ trưng bày. */
  standPrices: [3000, 20000, 100000],
  /** Còn hàng thì cứ `every` giây có một khách, mua một loại, tối đa `take` + số tầng món. */
  every: 60, take: 1,
  /** Tiệm đẹp thì khách trả thêm: charm × đẹp / (đẹp + charmHalf) phần trăm, tiến dần tới charm. */
  charm: 15, charmHalf: 400,
  /** Độ đẹp của chậu trưng bày theo độ hiếm, tăng 10% mỗi cấp; và của một món nông sản thường trên kệ. */
  potBeauty: [5, 12, 30, 70, 150], cropBeauty: 3,
  /** Tám khách quen lần lượt ghé. Có món thuộc nhóm mình thích thì họ mua món đó và trả thêm `tip` phần trăm. */
  tastes: ['R', 'Q', 'H', 'C', 'H', 'L', 'D', 'Q'] as CropGroup[], tip: 5,
  /** Danh tiếng = khách đã phục vụ + tim × `heart`. Mỗi mốc là một cấp tiệm; `rankShelves` là số kệ thêm ở cấp đó. */
  heart: 10, ranks: [0, 200, 1500, 6000, 20000, 50000], rankShelves: [0, 0, 1, 1, 2, 2],
};
export const RANK_NAMES = ['Gánh hàng rong', 'Sạp nhỏ', 'Tiệm quen', 'Tiệm đông khách', 'Tiệm nổi tiếng', 'Huyền thoại Phố Mây'];
/** Khách mây, cùng thứ tự với `SHOP.tastes` và hình guest-0 đến guest-7. */
export const GUESTS = ['Thỏ Mây', 'Gấu Nâu', 'Cáo Nhỏ', 'Mèo Lười', 'Ếch Xanh', 'Trâu Con', 'Cú Đêm', 'Sóc Nâu'];
/** `rank`: cần cấp tiệm này (tính từ 0). `crown`: chỉ dành cho tiệm từng vào top 3 tuần của Phố Mây. */
export const AWNINGS: { id: string; name: string; colors: [string, string]; rank?: number; crown?: true }[] = [
  { id: 'berry', name: 'Dâu', colors: ['#e8657a', '#fff3ec'] }, { id: 'sky', name: 'Trời', colors: ['#4c9be0', '#f1f8ff'] },
  { id: 'leaf', name: 'Lá', colors: ['#4fa565', '#f3faec'] }, { id: 'sun', name: 'Nắng', colors: ['#eda52f', '#fff8e2'] },
  { id: 'grape', name: 'Nho', colors: ['#8a63c9', '#f7f0ff'] }, { id: 'night', name: 'Đêm', colors: ['#3b4377', '#dfe3ff'] },
  { id: 'lotus', name: 'Sen', colors: ['#e58bb6', '#eaf7e4'], rank: 1 }, { id: 'jade', name: 'Ngọc', colors: ['#2f9c94', '#fdf3d8'], rank: 2 },
  { id: 'dusk', name: 'Hoàng hôn', colors: ['#d9603b', '#ffd08a'], rank: 3 }, { id: 'silk', name: 'Lụa tím', colors: ['#6b3fa0', '#f3c9e6'], rank: 4 },
  { id: 'gold', name: 'Dát vàng', colors: ['#c8922a', '#5a2f1c'], rank: 5 }, { id: 'star', name: 'Sao Phố Mây', colors: ['#2b3a8c', '#ffd85e'], crown: true },
];
export const STREET_TITLE = 'Ngôi sao Phố Mây';
export const SIGNS = ['Tiệm Mây', 'Góc Nắng', 'Vườn Nhỏ', 'Tiệm Hoa', 'Nhà Của Gió', 'Trạm Sao', 'Quán Mầm Non', 'Hiên Chậu Quý'];
export const HELLOS = ['Mời bạn ghé chơi!', 'Hoa mới hái sáng nay.', 'Chậu đẹp chờ người ngắm.', 'Ngồi nghỉ chân chút nhé!', 'Hôm nay trời đẹp ghê.', 'Tặng mình một tim nha!'];

// ---- Vòng quay ----
export type WheelId = 'gold' | 'gem';
/**
 * `odds` là tỷ lệ theo phần vạn của từng độ hiếm (1 = 0,01%), hiện nguyên trong game. Quay 10 lượt chỉ tính tiền 9 lượt
 * và chắc chắn có ít nhất một chậu bậc `sure`. Từ sau lượt thứ `pity.from`, mỗi lượt chưa có thì bậc `pity.rarity` thêm `pity.step` phần vạn, bớt ở bậc thấp nhất. Quay `pity.after` lượt liền chưa có bậc `pity.rarity` thì lượt đó chắc chắn có.
 */
export const WHEELS: Record<WheelId, { cost: number; ten: number; odds: number[]; sure: Rarity; pity: { after: number; rarity: Rarity; from: number; step: number } }> = {
  gold: { cost: 150, ten: 1350, odds: [8390, 1460, 140, 9, 1], sure: 1, pity: { after: 80, rarity: 2, from: 65, step: 100 } },
  gem: { cost: 10, ten: 90, odds: [0, 8495, 1400, 100, 5], sure: 2, pity: { after: 60, rarity: 3, from: 45, step: 60 } },
};
/** Màu sao băng khi ước, theo độ hiếm. Thần Thoại là cầu vồng. */
export const WISH_COLORS = ['#ffffff', '#58b4ff', '#b98cff', '#ffc53d', 'rainbow'];

/** Chậu nổi bật đổi mỗi tuần: [bậc, độ lệch trong vòng xoay]. Trúng bậc đó thì `share` cơ hội ra đúng chậu nổi bật. */
export const FEATURED: { share: number; picks: Record<WheelId, [Rarity, number][]> } = { share: 0.5, picks: { gem: [[3, 0], [2, 0]], gold: [[2, 3], [1, 0]] } };

// ---- Mua thẳng bằng Kim Cương ----
/** Giá một chậu tự chọn theo độ hiếm. Thần Thoại không bán. */
export const GEM_POT = [5, 25, 130, 1000];
/** Mở sớm một loại cây trong `ahead` loại kế tiếp: base + perTier × tầng của cây. */
export const GEM_CROP = { base: 20, perTier: 10, ahead: 3 };

// ---- Trò chơi hứng sao ----
/** Mỗi ngày `perDay` lượt có thưởng. Gold nhân số tầng, `xpPct` là phần trăm XP của cấp hiện tại. */
export const PLAY = {
  perDay: 3, seconds: 30,
  medals: [
    { score: 0, gold: 10, dust: 0, gems: 0, xpPct: 1 }, { score: 15, gold: 30, dust: 1, gems: 0, xpPct: 2 },
    { score: 30, gold: 60, dust: 2, gems: 0, xpPct: 4 }, { score: 45, gold: 100, dust: 3, gems: 1, xpPct: 6 },
  ],
};

// ---- Ngồi cùng vườn, khách quen, Tết ----
/** Ngồi yên một lúc rồi đứng dậy. Không bớt giờ của cây; `marks` là đồ trang trí tặng khi đủ số lần ngồi. */
export const SIT = { minutes: 25, perDay: 4, gold: 40, dust: 1, marks: [{ n: 4, item: 'hat' }, { n: 12, item: 'lantern' }, { n: 30, item: 'dragonfly' }, { n: 60, item: 'bicycle' }] };
/** Ba khách quen: vị trí trong GUESTS, số tim để nhận từng lá thư, và quà kèm thư. Giao một đơn được một tim, đơn đặc biệt hai tim. */
export const FOLK = {
  who: { rabbit: 0, bear: 1, owl: 6 } as Record<string, number>, special: 2, at: [2, 6, 12, 20, 30],
  prizes: [{ gold: 40, dust: 0 }, { gold: 60, dust: 1 }, { gold: 80, dust: 2 }, { gold: 100, dust: 3 }, { gold: 150, dust: 5, gems: 10 }] as Prize[],
};
/** Số ngày tính từ 1/1/1970, như `daily.day`. */
const dayNo = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;
/** Tết Đinh Mùi: mùng 1 là 6/2/2027. Cứ hai ngày mở thêm một phong bao, lỡ hôm nào thì mở bù tới hết `to`. Năm sau chỉ cần đổi ngày. */
export const TET = {
  year: 2027, from: dayNo(2027, 1, 31), to: dayNo(2027, 2, 15), every: 2, item: 'pole',
  prizes: [{ gold: 60, dust: 2 }, { gold: 80, dust: 3 }, { gold: 0, dust: 0, bag: { goldTicket: 2 } }, { gold: 120, dust: 5, gems: 10 }, { gold: 100, dust: 3, gems: 5 }] as Prize[],
};

// ---- Hành trình ----
export interface Chapter { name: string; story: string; tasks: [Metric, number][]; prize: Prize; /** Phần trăm kinh nghiệm của cấp hiện tại. */ xpPct: number }
/** Từng chặng một, xong cả ba việc thì nhận quà và mở chặng sau. */
export const JOURNEY: Chapter[] = [
  { name: 'Hạt mầm đầu tiên', story: 'Một cơn gió thả bạn xuống khu vườn bỏ quên giữa trời.', tasks: [['harvests', 15], ['delivered', 2], ['enhances', 2]], prize: { gold: 60, dust: 0, gems: 5 }, xpPct: 40 },
  { name: 'Tiệm nhỏ mở cửa', story: 'Khách mây nghe mùi cà rốt chín nên rủ nhau ghé lại.', tasks: [['served', 20], ['fusions', 1], ['tiers', 2]], prize: { gold: 0, dust: 5, gems: 5 }, xpPct: 40 },
  { name: 'Đêm sao rơi', story: 'Đêm nay sao rơi rất thấp, với tay là hái được.', tasks: [['wishes', 3], ['plays', 1], ['harvests', 50]], prize: { gold: 0, dust: 0, gems: 10, pot: 1 }, xpPct: 40 },
  { name: 'Người bạn tai dài', story: 'Thỏ Mây ngủ gật bên luống nho và xin ở lại phụ vườn.', tasks: [['level', 6], ['helped', 10], ['delivered', 10]], prize: { gold: 100, dust: 6, gems: 10 }, xpPct: 40 },
  { name: 'Vườn ba tầng', story: 'Tầng mây thứ ba thơm mùi hoa trăng.', tasks: [['tiers', 3], ['album', 7], ['plays', 4]], prize: { gold: 0, dust: 0, gems: 10, pot: 2 }, xpPct: 30 },
  { name: 'Bàn tay quen đất', story: 'Trồng đủ lâu, cây bắt đầu nhận ra bước chân bạn.', tasks: [['stars', 5], ['harvests', 150], ['best', 4]], prize: { gold: 0, dust: 12, gems: 15 }, xpPct: 30 },
  { name: 'Khu vườn rộn ràng', story: 'Tiệm Mây có khách quen, ngày nào cũng ghé.', tasks: [['level', 10], ['served', 300], ['delivered', 25]], prize: { gold: 150, dust: 0, gems: 15, pot: 1 }, xpPct: 30 },
  { name: 'Ánh vàng trong lá', story: 'Có những bông hoa chọn khác đi một chút.', tasks: [['mutants', 3], ['tiers', 4], ['enhances', 40]], prize: { gold: 0, dust: 20, gems: 20 }, xpPct: 30 },
  { name: 'Nhà sưu tầm trẻ', story: 'Kệ gỗ đầy dần, mỗi chiếc chậu một câu chuyện.', tasks: [['album', 10], ['helped', 100], ['plays', 12]], prize: { gold: 0, dust: 0, gems: 20, pot: 2 }, xpPct: 25 },
  { name: 'Trên tầng gió', story: 'Ở đây gió đổi hướng, và mây đọng lại như bông.', tasks: [['tiers', 5], ['level', 14], ['best', 7]], prize: { gold: 300, dust: 25, gems: 25 }, xpPct: 25 },
  { name: 'Phố đông khách', story: 'Từ xa đã thấy đèn lồng Tiệm Mây sáng.', tasks: [['served', 1500], ['delivered', 80], ['wishes', 40]], prize: { gold: 0, dust: 0, gems: 30, pot: 2 }, xpPct: 25 },
  { name: 'Chạm trời sao', story: 'Khu vườn bỏ quên ngày nào giờ nhìn thấy được từ những vì sao.', tasks: [['tiers', 7], ['album', 14], ['stars', 15]], prize: { gold: 0, dust: 0, gems: 50, pot: 3 }, xpPct: 25 },
];

// ---- Người làm vườn ----
export interface HelperDef {
  id: string; name: string; pick: boolean; plant: boolean; water: boolean; hours: number;
  /** Số tầng cần có để thuê; người mua bằng Kim Cương thì bằng 0. */
  tiers: number;
  /** Tiền thuê một ca, tính theo phần trăm tiền lời tối đa một tầng làm được trong ca. */
  feePct: number;
  /** Giá mua hẳn. 0 là không bán. */
  gems: number;
}
export const HELPERS: HelperDef[] = [
  { id: 'rabbit', name: 'Thỏ Mây', pick: true, plant: false, water: false, hours: 4, tiers: 2, feePct: 0, gems: 0 },
  { id: 'frog', name: 'Ếch Xanh', pick: false, plant: false, water: true, hours: 6, tiers: 3, feePct: 3, gems: 0 },
  { id: 'bear', name: 'Gấu Nâu', pick: true, plant: true, water: false, hours: 4, tiers: 4, feePct: 25, gems: 0 },
  { id: 'owl', name: 'Cú Đêm', pick: true, plant: false, water: true, hours: 8, tiers: 0, feePct: 0, gems: 300 },
  { id: 'fox', name: 'Cáo Nhỏ', pick: true, plant: true, water: true, hours: 8, tiers: 0, feePct: 10, gems: 600 },
];
/** Người làm đi một vòng mỗi `round` phút. Từ tầng 2 có một chỗ, thêm một chỗ mỗi `every` tầng. XP chỉ được một phần. */
export const HELP = { round: 30, from: 2, every: 4, xpPct: 50 };

// ---- Rương và nhiệm vụ tuần ----
/** Xong cả ba nhiệm vụ ngày thì mở rương này. */
export const DAY_CHEST: Prize = { gold: 20, dust: 3, gems: 2, bag: { compost: 1 } };
/** Năm việc trong tuần, đếm từ thứ Hai. Xong hết thì mở rương tuần. */
export const WEEK_TASKS: [Metric, number][] = [['harvests', 150], ['delivered', 12], ['served', 250], ['enhances', 10], ['plays', 6]];
export const WEEK_CHEST: Prize = { gold: 0, dust: 10, bag: { gemTicket: 1, sundial: 1 } };
/** Nghỉ từ `days` ngày trở lên thì có quà mừng quay lại. */
export const COMEBACK: { days: number; prize: Prize } = { days: 7, prize: { gold: 200, dust: 10, gems: 15, bag: { goldTicket: 3, compost: 3, silt: 2 } } };

// ---- Tăng tốc ----
export type BoostId = 'compost' | 'silt' | 'sundial';
/** Phân: phần trăm giờ gốc của cây. Phù sa: số phút. Đồng hồ: phần trăm giờ còn lại của mọi cây một tầng. */
export const BOOSTS = { compost: 15, silt: 30, sundial: 25, perDay: 10 };
/** Ủ nông sản thừa: cứ đủ giá trị này (nhân số tầng) thì được một Phân hữu cơ. */
export const COMPOST_WORTH = 100;
/** Giúp vườn bạn bè: giới hạn mỗi ngày và kinh nghiệm. `feed` là phần trăm giờ gốc được giảm. */
export const AID = { perDay: 10, perGarden: 3, received: 10, waterXp: 2, feedXp: 5, feed: 10 };
/** Đào cây bằng xẻng xong thì ô nghỉ từng này phút. */
export const DIG_REST = 1;

// ---- Thời tiết ----
/** Cứ `every` phút có một đợt nắng ấm hoặc mưa rào, giờ chung cho mọi người. Mưa tạnh thì có `after` phút sau mưa. */
export const WEATHER = { every: 200, sun: 15, rain: 10, after: 5, sunPct: 10, luck: 2 };
/** Một ngày trong game dài 12 phút: bình minh, ngày, hoàng hôn, đêm; mỗi số là phút kết thúc. */
export const DAY_ENDS = [1.5, 6, 8, 12];

// ---- Xanh mát ----
export interface GroundDef { id: string; name: string; price: number; tier: number; green: number; set: string }
/** Đồ trang trí đặt ở các chỗ cố định trên mỗi tầng. Món thứ hai giống nhau chỉ tính nửa điểm. */
export const GROUND: GroundDef[] = [
  { id: 'hat', name: 'Nón lá', price: 1500, tier: 1, green: 4, set: 'porch' },
  { id: 'jar', name: 'Chum nước', price: 3000, tier: 2, green: 5, set: 'porch' },
  { id: 'lantern', name: 'Đèn lồng', price: 7000, tier: 3, green: 6, set: 'feast' },
  { id: 'dragonfly', name: 'Chuồn chuồn tre', price: 12000, tier: 4, green: 5, set: 'feast' },
  { id: 'daybed', name: 'Chõng tre', price: 25000, tier: 5, green: 7, set: 'porch' },
  { id: 'bicycle', name: 'Xe đạp hoa', price: 60000, tier: 7, green: 8, set: 'market' },
  { id: 'trellis', name: 'Giàn mướp', price: 120000, tier: 9, green: 8, set: 'market' },
  { id: 'carrier', name: 'Gánh hàng', price: 250000, tier: 12, green: 9, set: 'market' },
  { id: 'pole', name: 'Cây nêu', price: 500000, tier: 15, green: 10, set: 'feast' },
];
export const SETS: Record<string, string> = { porch: 'Hiên quê', feast: 'Hội làng', market: 'Chợ sớm' };
export const SPOTS = 3;
export const GREEN = {
  decor: 60, tree: 4, set: 6, clean: 25, floor: 10, litter: 5, sweep: 3, fade: 6, kinds: 10, watered: 5,
  levels: [
    { name: 'Mộc mạc', at: 0, fast: 0, guests: 0, hours: 24 }, { name: 'Gọn gàng', at: 25, fast: 2, guests: 5, hours: 22 },
    { name: 'Xinh xắn', at: 50, fast: 4, guests: 10, hours: 20 }, { name: 'Rực rỡ', at: 75, fast: 6, guests: 15, hours: 18 },
    { name: 'Vườn tiên', at: 100, fast: 8, guests: 20, hours: 16 },
  ],
};

// ---- Nền trời, mái tiệm, trang phục ----
export interface StyleDef { id: string; slot: string; name: string; gold: number; gems: number }
/** `slot` là chỗ mặc: scene, front, hoặc tên người làm vườn. Chỉ để đẹp. */
export const STYLES: StyleDef[] = [
  { id: 'terrace', slot: 'scene', name: 'Ruộng bậc thang', gold: 20000, gems: 0 },
  { id: 'bay', slot: 'scene', name: 'Vịnh đá trên mây', gold: 80000, gems: 0 },
  { id: 'lotus', slot: 'scene', name: 'Đồng sen', gold: 0, gems: 80 },
  { id: 'town', slot: 'scene', name: 'Phố đèn lồng', gold: 0, gems: 120 },
  { id: 'thatch', slot: 'front', name: 'Mái lá', gold: 15000, gems: 0 },
  { id: 'tile', slot: 'front', name: 'Mái ngói', gold: 60000, gems: 0 },
  { id: 'cloth', slot: 'front', name: 'Mái vải xanh', gold: 0, gems: 50 },
  { id: 'oldtown', slot: 'front', name: 'Phố cổ vàng', gold: 0, gems: 100 },
  ...['rabbit', 'frog', 'bear', 'owl', 'fox'].flatMap((who) => [
    { id: `${who}-0`, slot: who, name: 'Áo bà ba', gold: 3000, gems: 0 }, { id: `${who}-1`, slot: who, name: 'Áo tơi', gold: 10000, gems: 0 }, { id: `${who}-2`, slot: who, name: 'Áo dài Tết', gold: 50000, gems: 0 },
    { id: `${who}-3`, slot: who, name: 'Áo rước đèn', gold: 0, gems: 40 },
  ]),
];

// ---- Thân thiết với người làm vườn ----
/** Mỗi ngày tặng một lần `n` nông sản; đúng món mình thích thì được nhiều điểm hơn. */
export const PALS = { n: 5, like: 3, other: 1, levels: [3, 12, 30, 60, 100], likes: { rabbit: 'carrot', frog: 'spinach', bear: 'pumpkin', owl: 'moonflower', fox: 'strawberry' } as Record<string, string> };

// ---- Thành tích ----
export type Metric = 'level' | 'fusions' | 'plays' | 'helped' | 'harvests' | 'delivered' | 'enhances' | 'best' | 'album' | 'tiers' | 'mutants' | 'stars' | 'served' | 'hearts' | 'days' | 'wishes';
export interface AchDef { id: Metric; icon: string; name: string; unit: string; goals: number[]; title: string }
/** Danh hiệu nhận được khi xong mốc thứ hai. */
export const ACHIEVEMENTS: AchDef[] = [
  { id: 'harvests', icon: '🌾', name: 'Mùa vàng', unit: 'lần thu hoạch', goals: [50, 500, 3000, 15000], title: 'Nông dân mây' },
  { id: 'delivered', icon: '📦', name: 'Giao tận nơi', unit: 'đơn đã giao', goals: [10, 100, 500, 2000], title: 'Người giao nắng' },
  { id: 'enhances', icon: '🔨', name: 'Búa không nghỉ', unit: 'lần đập chậu', goals: [10, 100, 500, 2000], title: 'Thợ rèn mây' },
  { id: 'best', icon: '💫', name: 'Đỉnh cao', unit: 'cấp chậu cao nhất', goals: [4, 8, 12, 16], title: 'Bậc thầy đập chậu' },
  { id: 'album', icon: '🪴', name: 'Nhà sưu tầm', unit: 'mẫu chậu', goals: [8, 20, 36, 51], title: 'Nhà sưu tầm' },
  { id: 'tiers', icon: '☁️', name: 'Leo mây', unit: 'tầng', goals: [3, 10, 25, 50, 100], title: 'Người leo mây' },
  { id: 'mutants', icon: '🌈', name: 'Hoa lạ', unit: 'lần gặp đột biến', goals: [1, 10, 50, 200], title: 'Thợ săn hoa lạ' },
  { id: 'stars', icon: '⭐', name: 'Tay nghề', unit: 'sao thành thạo', goals: [5, 20, 50, 100], title: 'Bàn tay xanh' },
  { id: 'served', icon: '🏮', name: 'Đông khách', unit: 'khách đã mua hàng', goals: [100, 1500, 8000, 40000], title: 'Chủ tiệm mát tay' },
  { id: 'hearts', icon: '💗', name: 'Được yêu mến', unit: 'tim nhận được', goals: [1, 10, 50, 200], title: 'Hàng xóm thân thiện' },
  { id: 'days', icon: '📅', name: 'Bền lòng', unit: 'ngày điểm danh', goals: [7, 30, 100, 365], title: 'Bạn của khu vườn' },
  { id: 'wishes', icon: '🌠', name: 'Ước nguyện', unit: 'lượt quay', goals: [10, 100, 500, 2000], title: 'Người gọi sao' },
];
/** Thưởng theo thứ tự mốc, giống nhau cho mọi thành tích. */
export const ACH_PRIZES: Prize[] = [{ gold: 100, dust: 5, gems: 5 }, { gold: 0, dust: 15, gems: 15, pot: 1 }, { gold: 0, dust: 40, gems: 30, pot: 2 }, { gold: 0, dust: 100, gems: 60, pot: 3 }, { gold: 0, dust: 200, gems: 120, pot: 3 }];
/** Mốc cuối của bộ sưu tập tặng riêng chậu này. */
export const ALBUM_POT = 'angel';
// ---- Bộ sưu tầm theo chủ đề ----
export interface AlbumDef { id: string; icon: string; name: string; pots: string[]; prize: Prize }
/** Mỗi mẫu chậu thuộc đúng một bộ. Đủ bộ thì nhận quà một lần; bán hay ghép mất chậu rồi vẫn tính là đã có. */
export const ALBUMS: AlbumDef[] = [
  { id: 'yard', icon: '🏡', name: 'Góc sân nhà', pots: ['clay', 'pine', 'pebble', 'jar', 'coconut', 'terrazzo'], prize: { gold: 0, dust: 5, gems: 5, bag: { goldTicket: 3 } } },
  { id: 'country', icon: '🌾', name: 'Đồng quê', pots: ['bamboo', 'waterwheel', 'koi', 'leafhat', 'coracle'], prize: { gold: 0, dust: 10, gems: 10, bag: { goldTicket: 5, silt: 2 } } },
  { id: 'kiln', icon: '🏺', name: 'Làng gốm', pots: ['porcelain', 'slate', 'indigo', 'celadon', 'crackle', 'chudau', 'flambe'], prize: { gold: 0, dust: 15, gems: 10, bag: { goldTicket: 5, gemTicket: 1 } } },
  { id: 'forest', icon: '⛰️', name: 'Núi rừng', pots: ['brocade', 'sapa', 'mint', 'coral', 'amethyst'], prize: { gold: 0, dust: 15, gems: 10, bag: { gemTicket: 2, compost: 3 } } },
  { id: 'wonder', icon: '⚙️', name: 'Xưởng kỳ lạ', pots: ['gear', 'aquarium', 'frost', 'dewglass', 'lava'], prize: { gold: 0, dust: 15, gems: 10, bag: { gemTicket: 2, sundial: 1 } } },
  { id: 'craft', icon: '🎨', name: 'Bàn tay nghệ nhân', pots: ['nacre', 'lacquer', 'woodblock', 'puppet', 'bronze'], prize: { gold: 0, dust: 20, gems: 20, bag: { gemTicket: 3 } } },
  { id: 'feast', icon: '🏮', name: 'Bốn mùa lễ hội', pots: ['peach', 'mooncake', 'candy', 'starlamp'], prize: { gold: 0, dust: 20, gems: 20, bag: { gemTicket: 4, sundial: 1 } } },
  { id: 'land', icon: '🗺️', name: 'Non sông gấm vóc', pots: ['tripods', 'hoian', 'pavilion', 'halong', 'stump'], prize: { gold: 0, dust: 40, gems: 50, bag: { gemTicket: 9 } } },
  { id: 'legend', icon: '🐉', name: 'Truyền thuyết', pots: ['drum', 'dragon', 'giong', 'lacbird', 'dragonfairy'], prize: { gold: 0, dust: 80, gems: 100, bag: { gemTicket: 18 } } },
  { id: 'dream', icon: '🌙', name: 'Trời đêm huyền ảo', pots: ['crescent', 'cauldron', 'neon', 'rainbow', 'angel'], prize: { gold: 0, dust: 80, gems: 100, bag: { gemTicket: 18 } } },
];
export const FIRST_TITLE = 'Người mới lên mây';
/** Ngày mới bắt đầu lúc 0 giờ Việt Nam. */
export const DAY_OFFSET_HOURS = 7;

export const xpToNext = (level: number) => 22 * level * level;
export const cropDef = (id: string) => CROPS.find((c) => c.id === id)!;
export const helperDef = (id: string) => HELPERS.find((h) => h.id === id)!;
export const styleDef = (id: string) => STYLES.find((x) => x.id === id)!;
export const groundDef = (id: string) => GROUND.find((x) => x.id === id)!;
export const albumDef = (id: string) => ALBUMS.find((x) => x.id === id)!;
export const potDef = (id: string) => POTS.find((p) => p.id === id)!;
export const decorDef = (id: string) => DECOR.find((d) => d.id === id)!;
