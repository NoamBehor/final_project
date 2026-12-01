import os
import json

BASE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DEFAULT_DICT_PATH = os.path.join(BASE_DIR, "he_50k.txt")

HEBREW_PREFIXES = ('ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ')
ENTITY_TAGS = {'PERSON', 'PER', 'ORG', 'LOC', 'GPE', 'FAC', 'NORP'}

_stanza_nlp = None
_stanza_unavailable = False
_local_bert_masker = None


def _get_stanza_nlp():
    global _stanza_nlp, _stanza_unavailable
    if _stanza_unavailable:
        return None
    if _stanza_nlp is None:
        import stanza
        for processors in ('tokenize,mwt,pos,ner', 'tokenize,ner', 'tokenize,mwt,pos'):
            try:
                _stanza_nlp = stanza.Pipeline(
                    lang='he',
                    processors=processors,
                    use_gpu=False,
                    verbose=False,
                )
                print(f"[Stanza] Loaded Hebrew pipeline with processors: {processors}")
                break
            except Exception:
                continue
        if _stanza_nlp is None:
            print("[Stanza] Warning: Hebrew pipeline unavailable.")
            _stanza_unavailable = True
    return _stanza_nlp


def _extract_protected_words(sentence: str) -> set[str]:
    """Extracts named entities (PER/LOC/GPE/ORG) and proper nouns (PROPN) from the full sentence."""
    protected = set()
    nlp = _get_stanza_nlp()
    if nlp is None or not sentence.strip():
        return protected

    doc = nlp(sentence)

    for ent in getattr(doc, 'ents', []):
        if ent.type in ENTITY_TAGS:
            for token in ent.text.split():
                clean = clean_punctuation(token)
                if clean:
                    protected.add(clean)
                    if len(clean) > 3 and clean[0] in HEBREW_PREFIXES:
                        protected.add(clean[1:])

    for sent in doc.sentences:
        for word in sent.words:
            if getattr(word, 'upos', None) == 'PROPN':
                clean = clean_punctuation(word.text)
                if clean and len(clean) > 2:
                    protected.add(clean)
                    if len(clean) > 3 and clean[0] in HEBREW_PREFIXES:
                        protected.add(clean[1:])

    return protected


def _get_bert_masker(external_masker=None):
    global _local_bert_masker
    if external_masker is not None:
        return external_masker
    if _local_bert_masker is None:
        from transformers import pipeline
        _local_bert_masker = pipeline("fill-mask", model="onlplab/alephbert-base")
    return _local_bert_masker


def _load_core_vocab(filepath=DEFAULT_DICT_PATH, max_words=35000):
    vocab = set()
    if not os.path.exists(filepath):
        return vocab
    with open(filepath, 'r', encoding='utf-8') as f:
        for line in f:
            parts = line.strip().split()
            if parts:
                vocab.add(parts[0])
            if len(vocab) >= max_words:
                break
    return vocab


VALID_HEBREW_WORDS = _load_core_vocab()


def clean_punctuation(word):
    return ''.join(char for char in word if char.isalpha())


def is_known_hebrew_word(clean_word: str, vocab: set[str]) -> bool:
    if clean_word in vocab:
        return True
    if len(clean_word) > 3 and clean_word[0] in HEBREW_PREFIXES:
        if clean_word[1:] in vocab:
            return True
    if len(clean_word) > 4 and clean_word[0] in HEBREW_PREFIXES and clean_word[1] in HEBREW_PREFIXES:
        if clean_word[2:] in vocab:
            return True
    return False


def analyze_spans(step1_json_data, bert_masker=None, valid_words=None):
    suspicious_words = []
    vocab = valid_words if valid_words is not None else VALID_HEBREW_WORDS
    masker = _get_bert_masker(bert_masker)

    for segment in step1_json_data:
        full_text = segment["text"]
        protected_entities = _extract_protected_words(full_text)
        if protected_entities:
            print(f"  [Stanza Guard] Protected entities in segment: {protected_entities}")

        for word_data in segment["words"]:
            original_word = word_data["word"]
            clean_word = clean_punctuation(original_word)
            acoustic_prob = word_data["probability"]

            # Filter 0: Stanza NER / Proper Noun Guard (protects people, countries, cities, orgs)
            stripped_one = clean_word[1:] if (len(clean_word) > 3 and clean_word[0] in HEBREW_PREFIXES) else ""
            if clean_word in protected_entities or (stripped_one and stripped_one in protected_entities):
                continue

            # Filter 1: Acoustic confidence from Whisper
            if acoustic_prob < 0.75:
                suspicious_words.append({
                    "word": original_word,
                    "reason": "Acoustic (Low Confidence)",
                    "score": round(acoustic_prob, 2)
                })
                continue

            # Filter 2: Cascading OOV check against core dictionary
            if clean_word and vocab and not is_known_hebrew_word(clean_word, vocab):
                suspicious_words.append({
                    "word": original_word,
                    "reason": "Lexical (OOV / Not in Dictionary)",
                    "score": round(acoustic_prob, 2)
                })
                continue

            # Filter 3: Contextual anomaly check with AlephBERT
            if len(clean_word) > 3:
                masked_text = full_text.replace(original_word, "[MASK]", 1)
                predictions = masker(masked_text, top_k=250)

                if len(predictions) > 0 and isinstance(predictions[0], list):
                    predictions = predictions[0]

                top_predicted_words = [
                    pred['token_str'].replace("##", "").strip()
                    for pred in predictions
                ]

                match_found = False
                for pred_word in top_predicted_words:
                    if pred_word == clean_word:
                        match_found = True
                        break
                    if len(pred_word) >= 3 and (pred_word in clean_word or clean_word in pred_word):
                        match_found = True
                        break

                if not match_found:
                    suspicious_words.append({
                        "word": original_word,
                        "reason": "Contextual Anomaly (BERT doesn't match context)",
                        "score": round(acoustic_prob, 2)
                    })

    return suspicious_words
