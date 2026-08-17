import os
import psycopg2
from dotenv import load_dotenv
from FlagEmbedding import BGEM3FlagModel

load_dotenv()

OWN_DB_URL = os.getenv("DATABASE_URL")
BKK_DB_URL = os.getenv("BKK_DATABASE_URL")

print("Loading BGE-M3 model (this may take a minute on first run)...")
model = BGEM3FlagModel('BAAI/bge-m3', use_fp16=True)

# Quick sanity check — confirm actual embedding dimension before
# processing real data, since we assumed 1024 when creating the column.
test_embedding = model.encode(["test"])['dense_vecs'][0]
print(f"Confirmed embedding dimension: {len(test_embedding)}")

def fetch_bkk_advisories():
    conn = psycopg2.connect(BKK_DB_URL)
    cur = conn.cursor()
    cur.execute("""
        SELECT a.id, a.text, cc.title
        FROM advisory a
        LEFT JOIN crop_calender cc ON cc.id = a.crop_calender_id
        WHERE a.active = 1 AND a.text IS NOT NULL
    """)
    rows = cur.fetchall()
    cur.close()
    conn.close()
    return rows

def store_embedding(conn, advisory_id, crop_title, text, embedding):
    cur = conn.cursor()
    cur.execute("""
        INSERT INTO advisory_embeddings (id, "bkkAdvisoryId", "cropTitle", text, embedding, "createdAt")
        VALUES (gen_random_uuid(), %s, %s, %s, %s::vector, now())
        ON CONFLICT ("bkkAdvisoryId") DO UPDATE
        SET embedding = EXCLUDED.embedding, text = EXCLUDED.text, "cropTitle" = EXCLUDED."cropTitle"
    """, (advisory_id, crop_title, text, embedding.tolist()))
    conn.commit()
    cur.close()

def main():
    print("Fetching advisories from BKK database...")
    advisories = fetch_bkk_advisories()
    print(f"Found {len(advisories)} advisories to embed.")

    own_conn = psycopg2.connect(OWN_DB_URL)

    for i, (advisory_id, text, crop_title) in enumerate(advisories):
        embedding = model.encode([text])['dense_vecs'][0]
        store_embedding(own_conn, advisory_id, crop_title, text, embedding)

        if (i + 1) % 100 == 0:
            print(f"Processed {i + 1}/{len(advisories)}")

    own_conn.close()
    print("Done. All embeddings stored.")

if __name__ == "__main__":
    main()
