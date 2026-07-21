---
name: python_visualization
description: Handles requests to create python visualizations, plots, or 3D cubes by generating interactive HTML files using Plotly instead of standard matplotlib windows.
---

# Python Interactive Visualization Skill

When the user asks you to create a Python visualization, plot, chart, or a 3D visualization (e.g., a 3D cube), you MUST follow these steps to ensure the output is visible in the web IDE:

1. **Do NOT use `matplotlib.pyplot.show()`** as it will hang the headless server.
2. **Use `plotly`** (or another interactive HTML generation library) to create an interactive web-based plot.
3. Save the resulting plot as an HTML file in the workspace directory (e.g., `cube.html` or `plot.html`).
   - Example: `fig.write_html('cube.html')`
4. After creating the script and running it successfully, you MUST output the following magic token exactly as shown to trigger the IDE's interactive preview:
   `[DEUS_PREVIEW_URL: http://localhost:3001/workspace/cube.html]`

## Example Python Script (3D Cube)
```python
import plotly.graph_objects as go
import numpy as np

# 8 vertices of a cube
x = [0, 1, 1, 0, 0, 1, 1, 0]
y = [0, 0, 1, 1, 0, 0, 1, 1]
z = [0, 0, 0, 0, 1, 1, 1, 1]

# 12 triangles connecting the vertices
i = [7, 0, 0, 0, 4, 4, 6, 6, 4, 0, 3, 2]
j = [3, 4, 1, 2, 5, 6, 5, 2, 0, 1, 6, 3]
k = [0, 7, 2, 3, 6, 7, 1, 1, 5, 5, 7, 6]

fig = go.Figure(data=[
    go.Mesh3d(
        x=x, y=y, z=z,
        i=i, j=j, k=k,
        color='cyan',
        opacity=0.5,
        flatshading=True
    )
])

fig.update_layout(scene=dict(
    xaxis=dict(showbackground=False),
    yaxis=dict(showbackground=False),
    zaxis=dict(showbackground=False)
))

fig.write_html("cube.html")
print("Interactive 3D cube saved to cube.html")
```

When you have run this script, remember to output `[DEUS_PREVIEW_URL: http://localhost:3001/workspace/cube.html]` so the user can interact with it immediately.
