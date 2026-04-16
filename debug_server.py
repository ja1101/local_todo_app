"""
Run this file with your IDE's debugger (right-click → Debug)
to debug the FastAPI backend with breakpoints.
"""
import uvicorn
from app import asgi

if __name__ == "__main__":
    uvicorn.run(asgi, host="0.0.0.0", port=5273)

