# Scene Traps and the trap editor

## Scene Traps

Open the **Regions** tools and click the **trap** button. The panel lists every trap on the scene, with its level, its state and how many times it has fired.

For each trap you can:

| Button | What it does |
|---|---|
| **Pan to** | Moves the view to the trap |
| **Reveal / Hide** | Shows the trap to every player, or hides it again |
| **Arm / Disarm** | Turns the trap on or off |
| **Trigger** | Sets the trap off on the selected token. Select a token first |
| **Reset** | Makes a spent trap ready to fire again |
| **Edit** | Opens the trap editor |

**Reveal all** and **Hide all** at the top change every trap on the scene at once.

Only the active GM can change traps.

### Trap states

| State | Meaning |
|---|---|
| Hidden | Not found yet. Players can't see it |
| Revealed | Found. Players it's revealed to can see it |
| Disarmed | Won't go off |
| Triggered | Going off right now |
| Spent | Already fired. Won't go off again until reset |

## The trap editor

The editor changes the rules of one placed trap. It has five tabs:

- **Basics:** name, level, severity, GM notes, and **Visible from the start** for traps players should see straight away, such as an obvious tripwire.
- **Trigger:** what sets it off, who it affects, whether it also triggers at the start of a turn, and **Ignore flying creatures**.
- **Detect and disarm:** the skill and difficulty to find it, whether passive scores notice it and from how far, and how it's disarmed.
- **Effect:** the area it hits, attack roll, saving throw, damage rolls and conditions.
- **Reset:** whether it rearms, and how many times it can fire in total (0 means no limit).

Click **Save changes** when you're done. If a value isn't valid, the editor opens the tab with the first problem and says what to fix.

**Restore preset rules** puts back the original rules for the trap's level. You can look over the changes before saving.
