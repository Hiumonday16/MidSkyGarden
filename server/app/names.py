"""Lọc tên người chơi phản cảm bằng tiếng Việt và tiếng Anh.

Tiếng Việt phải so cả dấu: "lồng đèn", "các", "đĩa" là chữ bình thường. Vì vậy chữ Việt có dấu chỉ so nguyên từ,
còn chữ không dấu chỉ chặn cụm từ hoặc viết tắt không thể hiểu cách khác. Từ lọt lưới thì người chơi báo cáo.
"""
import re
import unicodedata

# So nguyên từ, đúng dấu.
VI = {'lồn', 'cặc', 'kặc', 'buồi', 'địt', 'đjt', 'đụ', 'đéo', 'đĩ', 'cứt', 'đmm', 'đkm', 'đcm', 'đm'}
VI_PHRASES = ('mẹ mày', 'chó đẻ', 'đồ chó', 'con cặc', 'thằng ngu', 'con ngu')
# Người gõ không dấu.
PLAIN_PHRASES = ('dit me', 'djt me', 'dit con me', 'dit bo', 'du ma may', 'du me may', 'con cac', 'lon me may', 'me may', 'cai lon', 'cho de')
# So nguyên từ sau khi bỏ dấu và đổi số thành chữ.
WORDS = {'vcl', 'vkl', 'vcc', 'dcm', 'dkm', 'dmm', 'clgt', 'loz', 'ditme', 'ditmemay', 'dume', 'duma', 'concac',
         'shit', 'slut', 'cock', 'dick', 'cunt', 'cunts', 'rape', 'rapist', 'porn', 'porno', 'sex', 'sexy', 'cum', 'nazi', 'fag', 'fags', 'tits', 'asshole', 'bullshit',
         'dildo', 'penis', 'vagina', 'hentai'}
# Tiếng Anh nặng tới mức có mặt trong một từ là chặn.
PARTS = ('fuck', 'nigger', 'nigga', 'faggot', 'bitch', 'whore', 'pussy', 'hitler', 'motherf')
_LEET = str.maketrans('01345789', 'oieastbg')


def strip(s: str) -> str:
    """Bỏ dấu tiếng Việt: "Vườn Đủ Đầy" thành "vuon du day"."""
    s = unicodedata.normalize('NFD', s.lower()).replace('đ', 'd')
    return ''.join(c for c in s if not unicodedata.combining(c))


def _forms(word: str) -> set[str]:
    """Các cách đọc một từ: số thay chữ (sh1t), kéo dài chữ (fuuuck)."""
    out = {word}
    if re.search(r'[a-z]', word):
        out.add(word.translate(_LEET))
    return out | {re.sub(r'(.)\1+', r'\1', w) for w in out} | {re.sub(r'(.)\1{2,}', r'\1\1', w) for w in out}


def rude(name: str) -> bool:
    low = ' '.join(unicodedata.normalize('NFC', name).lower().split())
    flat = strip(low)
    words, plain = low.split(), flat.split()
    if VI & set(words) or any(f' {x} ' in f' {low} ' for x in VI_PHRASES):
        return True
    if flat == low and any(f' {x} ' in f' {flat} ' for x in PLAIN_PHRASES):  # gõ có dấu thì đã so ở trên
        return True
    if len(plain) > 2 and all(len(x) == 1 for x in plain):  # viết rời: f u c k
        plain = [*plain, ''.join(plain)]
    if flat != low:  # từ có dấu tiếng Việt thì không phải từ tiếng Anh
        plain = [b for a, b in zip(words, plain) if a == b] + plain[len(words):]
    return any(f in WORDS or any(x in f for x in PARTS) for w in plain for f in _forms(w))
