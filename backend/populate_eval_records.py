import sqlite3
import json

conn = sqlite3.connect('backend/sinhala_asr.db')
cur = conn.cursor()

# Clear existing rows if any
cur.execute("DELETE FROM records")

names = [
    "කේ. එම්. සුනිල් ශාන්ත", "එම්. ඒ. නිමල් පෙරේරා", "පී. කේ. කුමාරසිංහ", "ඩබ්ලිව්. එම්. චන්ද්‍රපාල",
    "එස්. ඒ. ජයවර්ධන", "කේ. ජී. දයාරත්න", "ආර්. එම්. බණ්ඩාර", "එච්. පී. සෝමපාල",
    "ඒ. එම්. අනුර කුමාර", "එම්. ඩී. සිරිසේන", "කේ. එල්. පියදාස", "ඩී. එම්. විමලරත්න",
    "ජී. ඩබ්ලිව්. ආරියදාස", "පී. ඒ. කරුණාරත්න", "එච්. එම්. ලයනල්", "ඩී. ජී. ධර්මසේන",
    "එස්. පී. රණසිංහ", "කේ. ඒ. ගුණසේකර", "එම්. එම්. ප්‍රේමතිලක", "ඩබ්ලිව්. ඒ. නිහාල්",
    "ආර්. ඒ. චන්ද්‍රසිරි", "කේ. එම්. විජේරත්න", "පී. එම්. ආරියරත්න", "එච්. කේ. සරත්චන්ද්‍ර"
]

regions = ["කොළඹ", "ගම්පහ", "කළුතර", "මහනුවර", "මාතලේ", "නුවරඑළිය", "ගාල්ල", "මාතර", "හම්බන්තොට", "කුරුණෑගල", "අනුරාධපුරය", "පොළොන්නරුව"]
occupations = ["ගොවිතැන්", "ව්‍යාපාරික", "රාජ්‍ය සේවක", "ස්වයං රැකියා", "ගුරු වෘත්තිය", "කාර්මික ශිල්පී"]

# 1. Insert 24 voice records (20 synced, 4 pending)
for i in range(24):
    name = names[i % len(names)]
    region = regions[i % len(regions)]
    occ = occupations[i % len(occupations)]
    status = "synced" if i < 20 else "pending"
    transcript = f"මගේ නම {name}. මම පදිංචිව ඉන්නේ {region}. මගේ රැකියාව {occ}."
    form_json = json.dumps({"name": name, "residence": region, "occupation": occ}, ensure_ascii=False)
    cur.execute("""
        INSERT INTO records (name, region, raw_transcript, current_residence, work_location, occupation, status, source, form_data_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'voice', ?)
    """, (name, region, transcript, region, region, occ, status, form_json))

# 2. Insert 15 scan records (12 synced, 3 pending)
scan_forms = [
    ("සමෘද්ධි සහනාධාර අයදුම්පත", "කොළඹ"),
    ("ග්‍රාම නිලධාරී පවුල් සංගණන පෝරමය", "ගම්පහ"),
    ("ඉඩම් හිමිකම් ලියාපදිංචි පත්‍රිකාව", "කුරුණෑගල"),
    ("ජ්‍යෙෂ්ඨ පුරවැසි දීමනා අයදුම්පත", "කළුතර"),
    ("ගෘහමූලික තොරතුරු සංගණනය", "මහනුවර")
]

for j in range(15):
    form_title, reg = scan_forms[j % len(scan_forms)]
    applicant = names[(j + 5) % len(names)]
    status = "synced" if j < 12 else "pending"
    transcript = f"ස්කෑන් කරන ලද පෝරමය: {form_title} (අයදුම්කරු: {applicant})"
    form_json = json.dumps({"form_title": form_title, "applicant": applicant, "district": reg}, ensure_ascii=False)
    cur.execute("""
        INSERT INTO records (name, region, raw_transcript, current_residence, work_location, occupation, status, source, form_data_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'scan', ?)
    """, (applicant, reg, transcript, reg, reg, "නොදනී", status, form_json))

conn.commit()
conn.close()
print("Populated 24 voice records and 15 scan records successfully!")
