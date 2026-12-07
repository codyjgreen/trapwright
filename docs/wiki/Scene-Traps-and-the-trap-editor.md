# Scene Traps and the trap editor

## Scene Traps

Open the **Regions** tools and click the **trap** button. The panel lists every trap on the scene.

![The Scene Traps panel: play-style switches at the top, a search box, and each trap with its tags, key numbers and icon buttons](images/scene-traps.png)

At the top, three switches set how traps play at your table. They are the same as the [Settings](Settings) of the same name:

| Switch | Choices |
|---|---|
| **When spotted** | **Ask me** (you decide who sees a spotted trap), **Spotter** (shown to whoever found it) or **Everyone** |
| **Saves** | **Players roll** or **GM rolls** |
| **Damage** | **GM applies** (press Apply on the result card) or **Automatic** |

Each trap shows chips for its severity, state, who can see it and its level, then a line of its key numbers: the DC to spot it, how to disarm it, the save or attack, and the damage.

Below that is a row of icon buttons. Hover one to see exactly what it will do to this trap, for example "Disarm: Thieves' Tools DC 15. Failing by 5 or more sets it off". Only the buttons that make sense right now are shown:

| Button | What it does |
|---|---|
| **Crosshairs** | Moves the view to the trap |
| **Eye** | Shows the trap to every player, or hides it again |
| **Shield / Bolt** | Switches the trap off, or arms it again |
| **Burst** | Sets the trap off on the selected token. Select a token first |
| **Arrow** | Resets a spent trap so it can fire again |
| **Pencil** | Opens the trap editor |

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

![The trap editor on its Detect and disarm tab, with drop-down lists for the skill and tool](images/trap-editor.png)

The editor changes the rules of one placed trap. It has five tabs:

- **Basics:** name, level, severity, GM notes, and **Visible from the start** for traps players should see straight away, such as an obvious tripwire.
- **Trigger:** what sets it off, who it affects, whether it also triggers at the start of a turn, and **Ignore flying creatures**.
- **Detect and disarm:** the skill and difficulty to find it, whether passive scores notice it and from how far, and how it's disarmed.
- **Effect:** the area it hits, attack roll, saving throw, damage rolls and conditions.
- **Reset:** whether it rearms, and how many times it can fire in total (0 means no limit).

Click **Save changes** when you're done. If a value isn't valid, the editor opens the tab with the first problem and says what to fix.

**Restore preset rules** puts back the original rules for the trap's level. You can look over the changes before saving.
