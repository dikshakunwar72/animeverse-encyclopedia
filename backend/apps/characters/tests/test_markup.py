from django.test import SimpleTestCase

from apps.characters.services.markup import first_int, parse_description, segments_text


class ParseDescriptionTests(SimpleTestCase):
    RAW = (
        "__Height:__ 149 cm\n"
        "__Family:__ [Al](https://anilist.co/character/12/Al) (brother), [Dad](https://anilist.co/character/9/Dad) (father)\n"
        "~!__Status:__ Alive!~\n\n"
        "Ed is __small__.<br><br>He _likes_ ~!a twist\n\nstill hidden!~ milk. [Wiki](https://example.com)"
    )

    def test_attributes(self):
        attrs, _ = parse_description(self.RAW)
        self.assertEqual([a["label"] for a in attrs], ["Height", "Family", "Status"])
        self.assertEqual(segments_text(attrs[0]["segments"]), "149 cm")
        self.assertEqual(attrs[1]["segments"][0]["anilist_character"], 12)
        self.assertTrue(attrs[2]["spoiler"])

    def test_paragraphs_strip_markup_and_keep_spoilers(self):
        _, paras = parse_description(self.RAW)
        self.assertEqual(segments_text(paras[0]), "Ed is small.")
        self.assertEqual([s["spoiler"] for s in paras[1]], [False, True])
        self.assertTrue(paras[2][0]["spoiler"])  # spoiler spanning a paragraph break
        self.assertEqual(paras[2][-1]["href"], "https://example.com")

    def test_no_html_survives(self):
        _, paras = parse_description("<b>Bold</b> <script>x</script>text")
        self.assertNotIn("<", segments_text(paras[0]))

    def test_empty(self):
        self.assertEqual(parse_description(""), ([], []))

    def test_first_int(self):
        self.assertEqual(first_int("15-16 (series)"), 15)
        self.assertIsNone(first_int("Unknown"))
