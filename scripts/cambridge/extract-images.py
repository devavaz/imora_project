import os
import re
import subprocess
import shutil
from pathlib import Path

ROOT = Path("/Users/avazbek/Desktop/get9")
TESTS_DIR = Path("/Users/avazbek/Desktop/tests")

def get_pdf_path(book_num):
    book_folder = TESTS_DIR / str(book_num)
    if not book_folder.exists():
        return None
    pdf_files = list(book_folder.glob("*.pdf"))
    if not pdf_files:
        return None
    return pdf_files[0]

def extract_writing_images_for_book(book_num):
    pdf_path = get_pdf_path(book_num)
    if not pdf_path:
        print(f"No PDF found for Book {book_num}")
        return

    print(f"\n--- Scanning Book {book_num}: {pdf_path.name} ---")
    
    # Use pdfinfo to get total pages
    info_proc = subprocess.run(["pdfinfo", str(pdf_path)], capture_output=True, text=True)
    m = re.search(r"Pages:\s+(\d+)", info_proc.stdout)
    if not m:
        print(f"Could not get page count for Book {book_num}")
        return
    total_pages = int(m.group(1))
    
    writing_pages = []
    
    # Determine if PDF has text layer
    txt_proc = subprocess.run(["pdftotext", "-f", "1", "-l", "20", str(pdf_path), "-"], capture_output=True, text=True)
    has_text = len(txt_proc.stdout.strip()) > 100
    
    print(f"  PDF has text layer: {has_text}")
    
    for page in range(1, total_pages + 1):
        found = False
        if has_text:
            txt_proc = subprocess.run(["pdftotext", "-f", str(page), "-l", str(page), str(pdf_path), "-"], capture_output=True, text=True)
            if re.search(r"WRITING\s+TASK\s+1", txt_proc.stdout, re.I):
                found = True
        else:
            # Render a low-res image for OCR
            tmp_ocr_prefix = f"/tmp/ocr_b{book_num}_p{page}"
            subprocess.run(["pdftoppm", "-png", "-r", "75", "-f", str(page), "-l", str(page), str(pdf_path), tmp_ocr_prefix])
            tmp_files = list(Path("/tmp").glob(f"ocr_b{book_num}_p{page}*"))
            if tmp_files:
                img_path = tmp_files[0]
                tess_proc = subprocess.run(["tesseract", str(img_path), "stdout"], capture_output=True)
                stdout_text = tess_proc.stdout.decode('utf-8', errors='ignore')
                if re.search(r"WRITING\s+TASK\s+1", stdout_text, re.I):
                    found = True
                img_path.unlink()
                
        if found:
            writing_pages.append(page)
            print(f"  Found Writing Task 1 on page {page}")

    if len(writing_pages) < 4:
        print(f"  Warning: Only found {len(writing_pages)} Writing Task 1 pages (expected 4)")
    
    # Map sequentially to Test 1, 2, 3, 4
    for idx, page in enumerate(writing_pages):
        test_num = idx + 1
        if test_num > 4:
            break
        
        dest_dir = ROOT / "public" / "cambridge" / f"cambridge-{book_num}" / f"test-{test_num}"
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_file = dest_dir / "writing-task-1.png"
        
        # Check if already exists, skip if so
        if dest_file.exists():
            print(f"  Skipping test-{test_num} (already exists)")
            continue
        
        # Render the page to PNG
        tmp_prefix = f"/tmp/page_b{book_num}_t{test_num}"
        subprocess.run(["pdftoppm", "-png", "-r", "200", "-f", str(page), "-l", str(page), str(pdf_path), tmp_prefix], check=True)
        
        tmp_files = list(Path("/tmp").glob(f"page_b{book_num}_t{test_num}*"))
        if not tmp_files:
            print(f"  Error: Render failed for page {page}")
            continue
        tmp_png = tmp_files[0]
        
        # Crop and save to public path
        print(f"  Cropping page {page} to {dest_file.relative_to(ROOT)}")
        crop_proc = subprocess.run([
            "magick", str(tmp_png),
            "-crop", "1400x950+200+450",
            "-trim", "+repage",
            str(dest_file)
        ])
        
        tmp_png.unlink()

def main():
    # Only run for books that are missing images to save time
    for book_num in range(1, 20):
        book_id = f"cambridge-{book_num}"
        book_dir = ROOT / "src" / "data" / "cambridge" / "books" / book_id
        if not book_dir.exists():
            continue
            
        # Check if any test is missing the writing image
        missing = False
        for test_num in range(1, 5):
            dest_file = ROOT / "public" / "cambridge" / book_id / f"test-{test_num}" / "writing-task-1.png"
            if not dest_file.exists():
                missing = True
                break
                
        if missing:
            extract_writing_images_for_book(book_num)

if __name__ == "__main__":
    main()
