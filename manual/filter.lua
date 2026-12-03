-- Pandoc filter: the manual's Markdown (written for GitHub) to Typst.
--  * the title is on the cover, not in the text
--  * GitHub's alerts become notes in the margin
--  * <kbd> becomes a key, a picture on its own becomes a figure
--  * "20 mm" and "page 2" do not break
local function typst(text) return pandoc.RawInline("typst", text) end
local function content(blocks)
  return pandoc.write(pandoc.Pandoc(blocks), "typst"):gsub("%s+$", "")
end

function Header(el)
  if el.level == 1 then return {} end
  el.level = el.level - 1
  return el
end

function RawInline(el)
  if el.text == "<kbd>" then return typst("#kbd[") end
  if el.text == "</kbd>" then return typst("]") end
end

function Div(el)
  local kind = el.classes[1]
  if kind ~= "note" and kind ~= "tip" and kind ~= "important" then return nil end
  local blocks = el.content:filter(function(b) return not (b.t == "Div" and b.classes:includes("title")) end)
  return pandoc.RawBlock("typst", "#margin-note(\"" .. kind .. "\")[" .. content(blocks) .. "]")
end

local function picture(img)
  local name = img.src:match("([%w-]+)%.jpg$")
  return pandoc.RawBlock("typst", "#picture(\"" .. name .. "\")[" .. content({ pandoc.Plain(img.caption) }) .. "]")
end
function Figure(el)
  local img
  el:walk({ Image = function(i) img = i end })
  return img and picture(img)
end
function Para(el)
  if #el.content == 1 and el.content[1].t == "Image" then return picture(el.content[1]) end
end

function Str(el)
  el.text = el.text:gsub("'", "’")
  return el
end
function Inlines(list)
  for i = 2, #list - 1 do
    local before, after = list[i - 1].text or "", list[i + 1].text or ""
    local unit = before:match("%d$") and (after:match("^mm") or after == "%")
    local page = (before == "Seite" or before == "page") and after:match("^%d")
    if list[i].t == "Space" and (unit or page) then list[i] = pandoc.Str("\u{a0}") end
  end
  return list
end
