// Lời kể ngắn cho cây và người làm vườn. Chỉ để đọc, không ảnh hưởng luật chơi.
export const CROP_STORIES: Record<string, string> = {
  carrot: 'Hạt cà rốt đầu tiên theo gió bay lên vườn mây.', strawberry: 'Dâu ưa trời mát, sáng nào cũng đọng sương.', sunflower: 'Hoa non quay theo mặt trời suốt cả ngày.',
  pumpkin: 'Bí ngô nằm phơi nắng, vỏ càng cứng càng để được lâu.', spinach: 'Đĩa rau muống xào tỏi có mặt trong bữa cơm khắp ba miền.', grape: 'Giàn nho che mát cả một góc vườn.',
  moonflower: 'Hoa mở cánh lúc chiều tối và khép lại khi nắng lên.', sweetpotato: 'Củ khoai lùi tro bếp là món quà vặt của nhiều tuổi thơ quê.', tulip: 'Củ hoa ngủ qua mùa lạnh rồi mới chịu nở.',
  daisy: 'Cuối thu, những gánh cúc họa mi lại về phố Hà Nội.', rice: 'Từ sông Hồng tới sông Cửu Long, đồng lúa chín vàng thơm mùi rơm mới.', lavender: 'Một luống oải hương đủ thơm cả tầng mây.',
  chili: 'Bữa cơm miền Trung hiếm khi thiếu trái ớt cay.', rose: 'Hoa hồng cần tay người chăm, gai chỉ để giữ mình.', kumquat: 'Cây quất Tứ Liên trĩu quả vàng, đón Tết trong nhiều nhà Hà Nội.',
  hydrangea: 'Đất chua cho hoa xanh, đất kiềm cho hoa hồng.', ginger: 'Lát gừng nóng xua cái lạnh miền núi.', lotus: 'Sen mọc từ bùn, thơm nhất lúc sáng sớm.',
  mushroom: 'Sau vụ lúa, rơm miền Tây ủ lên những cây nấm tròn như trứng.', tomato: 'Cà chua chín cây ngọt hơn hẳn quả hái non.', apricot: 'Mai vàng nở là miền Nam vào Tết.',
  corn: 'Bắp ngô nếp nướng than, thơm cả góc chợ đêm.', tea: 'Đồi chè Thái Nguyên cho chén trà xanh chát dịu, ngọt hậu.', 'bush-violet': 'Bụi hoa nhỏ, xa trông như một vệt mây tím.',
  peachblossom: 'Đào Nhật Tân khoe sắc hồng khi miền Bắc còn mưa phùn.', peony: 'Mẫu đơn nhiều lớp cánh, nở chậm mà nở to.', passionfruit: 'Ruột chanh dây vàng óng, chua ngọt giữa nắng gió Tây Nguyên.',
  blueberry: 'Quả nhỏ phủ một lớp phấn trắng như sương.', coffee: 'Tháng cuối năm, quả cà phê chín đỏ trên đất ba-dan Buôn Ma Thuột.', 'bush-rose': 'Hồng leo tự tìm chỗ bám rồi nở kín giàn.',
  buckwheat: 'Mùa thu, tam giác mạch phủ hồng các triền đá Hà Giang.', mango: 'Xoài cát Cao Lãnh nổi tiếng thịt mịn, thơm lừng.', watermelon: 'Dưa hấu ruột đỏ hay được bày trong ngày Tết miền Nam.',
  orchid: 'Cành lan như đàn bướm đậu, giữ hoa được cả tháng.', sesbania: 'Mùa nước nổi, bông điên điển vàng rực và lên bàn với nồi lẩu cá linh.', 'bush-meadow': 'Hoa dại của đồng cỏ, không ai trồng mà vẫn đẹp.',
  lychee: 'Đầu hè, vải thiều Bắc Giang đỏ khắp các triền đồi.', bougainvillea: 'Phần màu rực rỡ là lá bắc, bông hoa thật nhỏ xíu ở giữa.', artichoke: 'Atiso ưa cái lạnh Đà Lạt, phơi khô nấu trà thanh mát.',
  pomelo: 'Hoa bưởi thơm dịu, quả bưởi chung vui mâm cỗ Trung thu.', 'bush-cosmos': 'Cánh hoa mỏng, gió nhẹ là rung như cánh bướm.', pineapple: 'Phải hơn một năm cây dứa mới cho một quả.',
  'bush-hydrangea': 'Bụi tú cầu đổi màu theo đất nơi nó sống.', bauhinia: 'Tháng ba, hoa ban nở trắng núi rừng Tây Bắc.', chrysanthemum: 'Cúc mâm xôi nở tròn như một mâm hoa.',
  staranise: 'Cánh hồi Lạng Sơn làm nên mùi thơm của nồi phở.', 'bush-daisy': 'Bụi cúc vàng giữ nắng lại tới tận chiều.', durian: 'Người mê thì mê hẳn, mùi sầu riêng không lẫn vào đâu được.',
  dragonfruit: 'Hoa thanh long nở về đêm, to và thơm.', crystal: 'Hoa mọc từ hơi nước đông lại trên tầng mây cao.', ginseng: 'Loài sâm quý mọc dưới tán rừng núi Ngọc Linh.', starflower: 'Mỗi cánh hoa là một vệt sao băng ngủ quên.',
};

type Lines = { hello: string; rain: string; sun: string; night: string; pals: string[]; story: string };
/** `pals` là lời ở từng mức thân thiết từ 1 tới 4; mức 5 mở câu chuyện. */
export const HELPER_LINES: Record<string, Lines> = {
  rabbit: { hello: 'Chào bạn! Hôm nay cà rốt có ngọt không?', rain: 'Mưa rồi, tai mình ướt hết!', sun: 'Nắng ấm quá, muốn nằm lăn ra ngủ.', night: 'Khò… Mình chỉ chợp mắt chút thôi.',
    pals: ['Bạn nhớ mình thích cà rốt à?', 'Mình để dành cho bạn chỗ ngồi êm nhất.', 'Có bạn, vườn đỡ rộng hẳn.', 'Mình kể bạn nghe một bí mật nhé, sắp rồi!'],
    story: 'Thỏ Mây từng ngủ quên trên một đám mây và trôi tới tận đây. Nhà cũ ở đâu bạn ấy không nhớ, chỉ nhớ mùi cà rốt trong vườn bạn là mùi đầu tiên lúc tỉnh dậy. Từ đó bạn ấy không đi tìm nữa.' },
  frog: { hello: 'Ộp! Đất hôm nay hơi khô đó.', rain: 'Mưa! Ngày đẹp nhất trong tuần!', sun: 'Nắng thế này phải tưới sớm.', night: 'Đêm mát, mình ngồi nghe dế kêu.',
    pals: ['Rau muống! Bạn hiểu mình ghê.', 'Chum nước này mình lau riêng cho bạn.', 'Mưa xuống là mình hát cho bạn nghe.', 'Bạn có muốn biết vì sao mình gọi được mưa không?'],
    story: 'Bà của Ếch Xanh từng kể chuyện cóc kiện Trời để xin mưa cho hạ giới. Ếch Xanh không dám kiện ai, nên bạn ấy chọn cách khác: tưới từng gốc cây một, để Trời thấy mà ngượng.' },
  bear: { hello: 'Ừm… chào. Hạt giống mình xếp xong rồi.', rain: 'Mưa thì ngủ thêm một chút được không?', sun: 'Nắng tốt, trồng bí là hợp.', night: 'Đêm rồi, bạn cũng nghỉ đi.',
    pals: ['Bí ngô à… cảm ơn nhé.', 'Mình trồng thêm một hàng cho bạn đó.', 'Mình ít nói, nhưng mình thích ở đây.', 'Để mình pha trà rồi kể bạn nghe.'],
    story: 'Mùa đông nào Gấu Nâu cũng ngủ, và lần nào tỉnh dậy cũng tiếc vì lỡ mất hoa đào. Năm nay bạn ấy thức, đi khắp nơi để ngắm cho đủ, rồi dừng lại ở khu vườn lúc nào cũng có hoa.' },
  owl: { hello: 'Chào buổi… à, với mình thì là buổi tối.', rain: 'Mưa đêm nghe êm lắm.', sun: 'Chói quá, cho mình mượn cái nón.', night: 'Giờ này mình tỉnh nhất. Cứ để vườn mình trông.',
    pals: ['Hoa trăng! Thơm đúng lúc mình thức.', 'Đêm qua mình đếm được một trăm sao băng.', 'Mình ghi tên bạn vào sổ sao rồi.', 'Có một ngôi sao chưa ai đặt tên.'],
    story: 'Cú Đêm giữ một cuốn sổ ghi mọi ngôi sao từng rơi qua vườn. Trang đầu để trống suốt nhiều năm. Hôm nay bạn ấy viết tên bạn vào đó, vì theo bạn ấy thì có ngôi sao rơi xuống rồi ở lại.' },
  fox: { hello: 'Đến rồi à? Mình làm xong gần hết rồi nhé.', rain: 'Đuôi mình mà ướt là mình đình công đấy.', sun: 'Nắng đẹp, khách sẽ đông cho xem.', night: 'Suỵt, đi khẽ thôi, cây đang lớn.',
    pals: ['Dâu chín hả? Khai thật đi, bạn cần gì?', 'Thôi được, mình quý bạn thật đó.', 'Mình giữ cho bạn chỗ hàng ngon nhất chợ.', 'Đừng kể ai là mình từng đi lạc nhé.'],
    story: 'Cáo Nhỏ khoe mình đi khắp các tầng mây, chợ nào cũng thuộc. Thật ra bạn ấy đi lạc suốt, và mỗi khu chợ là một lần hỏi đường. Chỉ có đường về vườn bạn là bạn ấy chưa quên lần nào.' },
};
