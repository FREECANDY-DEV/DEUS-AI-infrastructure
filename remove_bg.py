import sys
import subprocess

try:
    from rembg import remove
    from PIL import Image
    
    images = [
        "readme-assets/feature_drop.png",
        "readme-assets/surface_map.png",
        "readme-assets/boot_sequence.png",
        "readme-assets/brain_plugin.png",
        "readme-assets/security_lock.png",
        "readme-assets/repo_layout.png",
        "readme-assets/stack_pills.png",
    ]
    
    for path in images:
        try:
            print(f"Processing {path}...")
            input_img = Image.open(path)
            output_img = remove(input_img)
            output_img.save(path)
            print(f"Done {path}")
        except Exception as e:
            print(f"Failed {path}: {e}")
except ImportError:
    print("Installing rembg and filetype...")
    subprocess.run([sys.executable, "-m", "pip", "install", "rembg", "filetype", "onnxruntime", "pillow"])
    print("Installed missing. Run again.")
