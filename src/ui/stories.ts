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

/** Chuyện cây kể sau mỗi lần ngồi cùng vườn, lần lượt từng chuyện. */
export const TALES: [string, string][] = [
  ['Hạt ngủ', 'Có hạt nằm trong đất rất lâu, ai cũng tưởng nó quên nảy mầm. Nó bảo nó đang nghe xem trời đã ấm chưa.'],
  ['Chiếc chậu nứt', 'Chậu nứt ngại không dám nhận cây. Mùa mưa tới, chậu lành đọng nước, chỉ cây trong chậu nứt là khỏe.'],
  ['Ốc sên đi chơi', 'Ốc sên mất ba ngày để qua hết một luống rau. Hỏi có lâu không, nó bảo không, vì ngày nào cũng có chỗ đẹp để dừng.'],
  ['Hai cái bóng', 'Cây cao lo bóng mình che mất nắng của cây thấp. Cây thấp cười, bảo trưa hè nào nó cũng ngủ ngon nhờ cái bóng ấy.'],
  ['Gió nhớ tên', 'Gió đi qua nhiều vườn nên hay quên tên. Nó tặng mỗi cây một tiếng xào xạc riêng, lần sau nghe là nhận ra.'],
  ['Giọt sương', 'Giọt sương từng sợ mặt trời, vì sáng nào cũng tan. Nhưng đêm nào nó cũng về lại đúng chiếc lá cũ, nên dần bớt sợ.'],
  ['Bù nhìn canh giấc', 'Bù nhìn đứng giữa ruộng, chim đậu kín hai vai. Hỏi sao không đuổi, nó bảo đang canh cho chúng ngủ.'],
  ['Đôi ủng bỏ quên', 'Đôi ủng nằm ngoài vườn qua một mùa mưa. Lúc tìm lại, chiếc bên trái đã có cây dương xỉ, nên chủ vườn đi mua đôi khác.'],
  ['Cây nở muộn', 'Cả vườn nở hết, còn một cây đứng im. Cuối thu, khi ai cũng nhớ hoa, nó mới nở.'],
  ['Mảnh trời trong giếng', 'Giếng nhỏ giữ được một mảnh trời. Người ta múc nước cả ngày, tới tối mảnh trời vẫn còn nguyên.'],
  ['Đom đóm con', 'Đom đóm con hỏi đèn nhỏ vậy thì soi được gì. Mẹ nó bảo: đủ để một con khác biết đường mà tới.'],
  ['Chiếc ghế trống', 'Trong vườn có chiếc ghế không ai nhận là của mình. Hôm nay bạn ngồi đó, và mấy cái cây bàn nhau giữ chỗ cho bạn.'],
];
/** Thư của khách quen, mỗi người một chuyện dài năm lá. */
export const LETTERS: Record<string, { title: string; text: string[] }> = {
  rabbit: { title: 'Đám mây đi lạc', text: [
    'Chào bạn, mình là Thỏ Mây ở tầng trên. Giỏ hàng bạn gửi còn thơm mùi đất, mình ngửi mãi mới nỡ ăn. Bạn có hay nhìn lên không? Đám mây hình cái gối là chỗ mình ngủ.',
    'Hôm qua mình ngủ quên, đám mây trôi mất nửa ngày đường. Mình lo lắm, rồi ngửi thấy mùi vườn bạn ở phía dưới. Từ nay mình lấy vườn bạn làm cột mốc nhé.',
    'Có người hỏi quê mình ở đâu. Mình nghĩ cả buổi chiều mà chỉ nhớ một cánh đồng rất xanh và tiếng ai gọi về ăn cơm. Đừng buồn giùm mình, kể được cho bạn là mình nhẹ người rồi.',
    'Mình buộc một sợi dây từ đám mây xuống góc hàng rào nhà bạn. Dây mảnh thôi, gió mạnh là đứt. Vậy mà ba đêm rồi nó vẫn còn, chắc gió cũng nể bạn.',
    'Sáng nay mình tháo sợi dây. Không phải để đi đâu, mà vì đám mây đã tự đứng yên. Mình nghĩ nhà là chỗ không cần buộc dây nữa. Tối nay bạn nấu gì, cho mình xuống ăn với.',
  ] },
  bear: { title: 'Mùa đông không ngủ', text: [
    'Ừm. Hàng tới rồi, đủ cả. Mình không giỏi viết thư nên gửi kèm một ít trà. Uống lúc còn nóng.',
    'Mọi năm giờ này mình đang ngủ. Năm nay mình đặt sáu cái đồng hồ, chỉ nghe được cái thứ sáu. Ngoài cửa sổ có tuyết. Hóa ra tuyết rơi không có tiếng.',
    'Mình hỏi khắp nơi xem hoa đào nở trông ra sao. Người bảo giống khói hồng, người bảo giống má trẻ con. Mình ghi hết lại, để xem ai nói đúng.',
    'Buồn ngủ quá. Mình đi bộ quanh hồ cho tỉnh, đếm bước được bốn nghìn thì quên mất số. Lúc về thấy giỏ rau của bạn trước cửa. Ăn xong tỉnh hẳn.',
    'Nở rồi. Sáng nay, một bông, ở cành thấp nhất. Mình đứng nhìn tới lúc vai đọng sương. Không giống khói, cũng không giống má ai cả. Mình gửi bạn một cành chưa nở, để bạn cũng được chờ.',
  ] },
  owl: { title: 'Cuốn sổ sao', text: [
    'Xin lỗi vì viết giờ này, với mình đang là giữa trưa. Đèn vườn bạn là đốm sáng tắt cuối cùng mỗi đêm. Mình có ghi lại, mong bạn không phiền.',
    'Mình giữ một cuốn sổ, mỗi ngôi sao rơi một dòng: ngày, giờ, hướng gió, và điều ước nghe lỏm được. Phần lớn người ta ước được ngủ ngon.',
    'Có một ngôi sao mình theo dõi bảy năm nay. Nó nhấp nháy lệch nhịp, như đang cố nói gì. Đêm qua mình nháy đèn trả lời, và nó sáng đều được một lúc.',
    'Trang đầu cuốn sổ để trống. Ngày mới tập ghi, mình bỏ lỡ ngôi sao đầu tiên vì mải gọt bút chì. Mình giữ trang trống ấy để nhớ là phải ngẩng lên.',
    'Đêm nay ngôi sao lệch nhịp rơi. Mình thấy trọn vẹn, không gọt bút chì. Nó rơi về phía vườn bạn. Sáng mai nếu thấy cây nào cao hơn một chút, bạn đừng ngạc nhiên nhé.',
  ] },
};
/** Mỗi phong bao Tết một mẩu chuyện. */
export const TET_LINES: [string, string][] = [
  ['Dọn vườn', 'Lau từng chiếc chậu, quét sạch lối đi. Năm cũ về bằng cửa trước cho đàng hoàng.'],
  ['Nồi bánh chưng', 'Cả xóm mây góp lá, góp nếp. Gấu Nâu nhận canh lửa và lần đầu tiên thức trắng đêm.'],
  ['Chợ hoa', 'Cáo Nhỏ vác về một cành đào, dọc đường ai xin cũng cho một bông. Tới nơi còn đúng ba bông đẹp nhất.'],
  ['Mùng một', 'Sáng nay ai cũng nói khẽ, như sợ làm rơi năm mới. Chúc vườn bạn bốn mùa có hoa.'],
  ['Chuông trên ngọn nêu', 'Thỏ Mây trèo lên buộc chiếc chuông nhỏ. Từ nay gió đi qua là cả vườn biết.'],
];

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
