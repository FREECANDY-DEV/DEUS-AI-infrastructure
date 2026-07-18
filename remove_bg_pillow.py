import sys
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
        img = Image.open(path).convert("RGBA")
        datas = img.getdata()
        
        newData = []
        for item in datas:
            # item is (R, G, B, A)
            # If the pixel is very dark (close to black), make it transparent
            if item[0] < 15 and item[1] < 15 and item[2] < 15:
                newData.append((0, 0, 0, 0))
            else:
                newData.append(item)
                
        img.putdata(newData)
        img.save(path, "PNG")
        print(f"Done {path}")
    except Exception as e:
        print(f"Failed {path}: {e}")
