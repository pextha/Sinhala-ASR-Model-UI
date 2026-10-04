from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from database import init_db
from routers import records, voice, scan, templates


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: initialize the database
    init_db()
    yield
    # Shutdown: nothing to clean up for SQLite


app = FastAPI(
    title="Sinhala ASR Model UI — Backend",
    description="Backend API for the Sinhala speech data collection application.",
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS — allow the React dev server, Android app, and all web origins to connect ──
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://localhost",
        "http://localhost",
        "capacitor://localhost",
        "ionic://localhost",
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "*",
    ],
    allow_origin_regex=r"^(https?://.*|capacitor://.*|ionic://.*)",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# ── Register routers ──
app.include_router(records.router)
app.include_router(voice.router)
app.include_router(scan.router)
app.include_router(templates.router)


# Removed root endpoint to allow frontend serving on /


import os
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

@app.get("/api/health", tags=["health"])
def health_check():
    return {"status": "healthy"}

# Mount the built React frontend if present
candidate_paths = [
    os.environ.get("FRONTEND_DIST", ""),
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend", "dist"),
    os.path.join(os.path.dirname(__file__), "static"),
    "/frontend/dist",
]
frontend_dist = next((p for p in candidate_paths if p and os.path.isdir(p)), None)
if frontend_dist:
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dist, "assets")), name="assets")
    
    @app.get("/{full_path:path}")
    async def serve_frontend(full_path: str):
        path = os.path.join(frontend_dist, full_path)
        if os.path.isfile(path):
            return FileResponse(path)
        return FileResponse(os.path.join(frontend_dist, "index.html"))
