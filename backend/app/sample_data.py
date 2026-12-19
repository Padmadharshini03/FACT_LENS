"""Fictional demonstration cases from FactLens_Sample_Case_Information.docx.

Only the case details and statements are imported. Expected findings are NOT stored here —
the engine must derive them from the statement text (see tests/test_acceptance.py).
"""

SAMPLE_CASES = [
    {
        "id": "CASE-001",
        "title": "Warehouse Incident",
        "description": "Fictional incident at a warehouse involving a red delivery van entering the main gate in the evening.",
        "incident_date": "2026-12-18",
        "location": "Greenfield Warehouse",
        "statements": [
            ("Witness A", "Security Guard", "I was on duty at Greenfield Warehouse on 18 December 2026. At 8:00 PM, a red delivery van entered the main gate. I noticed three people standing near the loading area. The warehouse door was open when the van arrived. I left the security cabin at 9:00 PM."),
            ("Witness B", "Warehouse Employee", "On 18 December 2026, I was working at Greenfield Warehouse. The red delivery van entered the main gate at 10:00 PM. I noticed five people standing near the loading area. The warehouse door was closed when the van arrived. I left the warehouse at 11:00 PM."),
            ("Witness C", "Delivery Supervisor", "On 18 December 2026, I saw the red delivery van enter Greenfield Warehouse at 8:00 PM. There were three people near the loading area. The warehouse door was open when the van arrived. I completed my shift at 9:30 PM."),
        ],
    },
    {
        "id": "CASE-002",
        "title": "Missing Office Equipment",
        "description": "Fictional report of laptops removed from an office storage room in the afternoon.",
        "incident_date": "2026-12-17",
        "location": "Horizon Office",
        "statements": [
            ("Witness A", "Receptionist", "At 4:00 PM on 17 December 2026, I saw a person wearing a black jacket enter the office. The person carried two laptops out of the storage room at 4:30 PM."),
            ("Witness B", "Office Assistant", "At 4:00 PM on 17 December 2026, I saw a person wearing a white jacket enter the office. The person carried four laptops out of the storage room at 4:30 PM."),
            ("Witness C", "Manager", "At 4:00 PM on 17 December 2026, I noticed a person wearing a black jacket entering the office. At 4:30 PM, I saw two laptops being carried out of the storage room."),
        ],
    },
    {
        "id": "CASE-003",
        "title": "Parking Lot Incident – Consistency Control",
        "description": "Fictional control case with consistent, paraphrased statements. Used to test false-positive resistance.",
        "incident_date": "2026-12-16",
        "location": "Sunrise Parking Area",
        "statements": [
            ("Witness A", "", "At 6:00 PM on 16 December 2026, a blue car entered the Sunrise Parking Area. Two people were inside the car."),
            ("Witness B", "", "At 6:00 PM on 16 December 2026, I saw a blue car enter the Sunrise Parking Area. There were two people inside the vehicle."),
            ("Witness C", "", "A blue car entered the Sunrise Parking Area at 6:00 PM on 16 December 2026. The vehicle contained two people."),
        ],
    },
    {
        "id": "CASE-004",
        "title": "Laboratory Equipment Incident – Event Sequence",
        "description": "Fictional laboratory incident where witnesses describe the order of equipment shutdown and panel opening.",
        "incident_date": "2026-12-15",
        "location": "Nova Research Lab",
        "statements": [
            ("Witness A", "", "At 2:00 PM, the equipment was switched off. At 2:15 PM, the technician opened the equipment panel."),
            ("Witness B", "", "At 2:00 PM, the technician opened the equipment panel. At 2:15 PM, the equipment was switched off."),
        ],
    },
]
