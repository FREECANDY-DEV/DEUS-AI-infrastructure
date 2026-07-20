import csv
import sys
import argparse
import os
from collections import defaultdict

def main():
    parser = argparse.ArgumentParser(description="DEUS Fast Importer - Pre-process massive datasets for ultra-fast DEUS browser ingestion.")
    parser.add_argument("input_file", help="Path to the input CSV file")
    parser.add_argument("output_file", help="Path to the output optimized CSV file")
    parser.add_argument("--dedupe", action="store_true", help="Deduplicate rows by email or phone before importing")
    
    args = parser.parse_args()
    
    if not os.path.exists(args.input_file):
        print(f"Error: File {args.input_file} not found.")
        return

    print(f"Reading {args.input_file}...")
    
    # DEUS preferred columns for native fast-path parsing (bypasses AI)
    deus_cols = ["name", "email", "phone", "location", "gender", "age", "dob", "contact"]
    
    rows_processed = 0
    records = []
    
    # Deduplication indexes
    email_index = {}
    phone_index = {}
    
    with open(args.input_file, mode='r', encoding='utf-8', errors='replace') as infile:
        reader = csv.DictReader(infile)
        
        # Map input columns to DEUS columns via naive substring matching
        col_map = {}
        for col in reader.fieldnames:
            c_low = col.lower()
            if "name" in c_low or "first" in c_low or "last" in c_low: col_map[col] = "name"
            elif "email" in c_low or "mail" in c_low: col_map[col] = "email"
            elif "phone" in c_low or "mobile" in c_low or "tel" in c_low: col_map[col] = "phone"
            elif "loc" in c_low or "city" in c_low or "address" in c_low: col_map[col] = "location"
            elif "gender" in c_low or "sex" in c_low: col_map[col] = "gender"
            elif "age" in c_low: col_map[col] = "age"
            elif "dob" in c_low or "birth" in c_low: col_map[col] = "dob"
        
        for row in reader:
            rows_processed += 1
            if rows_processed % 100000 == 0:
                print(f"Processed {rows_processed} rows...")
                
            clean_row = {c: "" for c in deus_cols}
            
            # Populate standard columns
            for in_col, deus_col in col_map.items():
                val = str(row.get(in_col, "")).strip()
                if val:
                    if clean_row[deus_col]:
                        clean_row[deus_col] += " " + val
                    else:
                        clean_row[deus_col] = val
                        
            # If no name found but we have contact info, use it as fallback
            if not clean_row["name"]:
                clean_row["name"] = clean_row["email"] or clean_row["phone"] or "Unknown"
                
            email_key = clean_row["email"].lower()
            phone_key = "".join(filter(str.isdigit, clean_row["phone"]))
            
            if args.dedupe:
                if email_key and email_key in email_index:
                    continue
                if phone_key and len(phone_key) >= 7 and phone_key in phone_index:
                    continue
                    
                if email_key: email_index[email_key] = True
                if phone_key and len(phone_key) >= 7: phone_index[phone_key] = True
                
            records.append(clean_row)

    print(f"Writing {len(records)} optimized records to {args.output_file}...")
    
    with open(args.output_file, mode='w', encoding='utf-8', newline='') as outfile:
        writer = csv.DictWriter(outfile, fieldnames=deus_cols)
        writer.writeheader()
        writer.writerows(records)
        
    print("Done! You can now drag and drop this optimized CSV directly into DEUS.")
    print("DEUS will recognize the standard headers and import it at maximum speed.")

if __name__ == "__main__":
    main()
