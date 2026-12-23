import json
import os
import sys
import tempfile
import unittest
import zipfile
import xml.etree.ElementTree as ET

SOURCE_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "main", "python")
)
sys.path.insert(0, SOURCE_DIR)

import document_generator


class DocumentGeneratorTests(unittest.TestCase):
    def test_docx_contains_valid_word_parts_and_content(self):
        with tempfile.TemporaryDirectory() as output_dir:
            result = json.loads(document_generator.generate_document(
                json.dumps({
                    "title": "Wetland report",
                    "format": "docx",
                    "author": "Test",
                    "content": (
                        "## Hydroperiod\n\nWetland **inundation** patterns.\n\n"
                        "- Seasonal flooding\n- Dry-season exposure\n\n"
                        "| Month | Water |\n|---|---|\n| July | High |"
                    ),
                }),
                output_dir,
            ))
            self.assertTrue(os.path.isfile(result["file_path"]))
            with zipfile.ZipFile(result["file_path"]) as archive:
                document = ET.fromstring(archive.read("word/document.xml"))
                self.assertIn("word/styles.xml", archive.namelist())
                text = "".join(
                    node.text or ""
                    for node in document.iter()
                    if node.tag.endswith("}t")
                )
                self.assertIn("Wetland report", text)
                self.assertIn("Hydroperiod", text)
                self.assertIn("inundation", text)
                self.assertIn("July", text)

    def test_markdown_and_text_files(self):
        with tempfile.TemporaryDirectory() as output_dir:
            for fmt, extension in (("md", ".md"), ("txt", ".txt")):
                result = json.loads(document_generator.generate_document(
                    json.dumps({
                        "title": "Example",
                        "content": "A paragraph.",
                        "format": fmt,
                    }),
                    output_dir,
                ))
                self.assertTrue(result["file_path"].endswith(extension))
                with open(result["file_path"], encoding="utf-8") as stream:
                    self.assertIn("A paragraph.", stream.read())

    def test_invalid_format_is_rejected(self):
        with tempfile.TemporaryDirectory() as output_dir:
            with self.assertRaises(ValueError):
                document_generator.generate_document(
                    json.dumps({
                        "title": "Example",
                        "content": "Body",
                        "format": "py",
                    }),
                    output_dir,
                )

    def test_duplicate_names_do_not_overwrite(self):
        with tempfile.TemporaryDirectory() as output_dir:
            request = json.dumps({
                "title": "Same",
                "content": "Body",
                "format": "txt",
            })
            first = json.loads(
                document_generator.generate_document(request, output_dir)
            )
            second = json.loads(
                document_generator.generate_document(request, output_dir)
            )
            self.assertNotEqual(first["file_path"], second["file_path"])
            self.assertTrue(os.path.isfile(first["file_path"]))
            self.assertTrue(os.path.isfile(second["file_path"]))


if __name__ == "__main__":
    unittest.main()
