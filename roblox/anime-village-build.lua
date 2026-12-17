--!nocheck
-- ============================================================================
--  ANIME VILLAGE — ماب جاهز لـ Roblox Studio
--  الاستخدام: تبويب Script → Command Bar → الصق الكل → Enter
--  (أو: افتح Script جديد، الصق، واضغط Run — يشتغل على السيرفر)
--  يبني: أرضية عشبية، ميدان حجري، بيوت خشبية بأسقف مائلة، بوابة توري،
--         مزار صغير، أشجار كرز، فوانيس ورقية بإضاءة، سياج، لوحة ترحيب،
--         سبون في النص، وإضاءة غروب سينمائية.
--  ملاحظة: يمسح محتوى Workspace الحالي (ما عدا الكاميرا والتضاريس) — احفظ نسخة قبل.
-- ============================================================================

local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")

local CONFIG = {
	night = false,          -- true = جو ليلي نيون
	plotSize = 260,         -- طول ضلع الماب
	houses = 6,
	cherryTrees = 12,
	lanterns = 10,
	keepExisting = false,   -- true = لا تمسح الموجود
}

local V3, C3, CF = Vector3.new, Color3.fromRGB, CFrame.new

-- ============================ أدوات مساعدة ============================
local map = nil
local function part(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Material = Enum.Material.SmoothPlastic
	p.Color = C3(200, 200, 200)
	for k, v in pairs(props) do
		if k ~= "Parent" then
			p[k] = v
		end
	end
	p.Parent = props.Parent or map
	return p
end

local function wedge(props)
	local w = Instance.new("WedgePart")
	w.Anchored = true
	w.TopSurface = Enum.SurfaceType.Smooth
	w.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in pairs(props) do
		if k ~= "Parent" then
			w[k] = v
		end
	end
	w.Parent = props.Parent or map
	return w
end

local function ball(props)
	local b = Instance.new("Part")
	b.Shape = Enum.PartType.Ball
	b.Anchored = true
	b.CanCollide = false
	b.Material = Enum.Material.SmoothPlastic
	for k, v in pairs(props) do
		if k ~= "Parent" then
			b[k] = v
		end
	end
	b.Parent = props.Parent or map
	return b
end

local function cylinder(props)
	local c = Instance.new("Part")
	c.Shape = Enum.PartType.Cylinder
	c.Anchored = true
	c.CanCollide = true
	c.Material = Enum.Material.SmoothPlastic
	for k, v in pairs(props) do
		if k ~= "Parent" then
			c[k] = v
		end
	end
	c.Parent = props.Parent or map
	return c
end

local function folder(name, parent)
	local f = Instance.new("Folder")
	f.Name = name
	f.Parent = parent or map
	return f
end

-- ============================ التنظيف ============================
if not CONFIG.keepExisting then
	for _, child in ipairs(Workspace:GetChildren()) do
		if child:IsA("BasePart") or child:IsA("Model") or child:IsA("Folder")
			or child:IsA("SpawnLocation") or child:IsA("Decal") or child:IsA("MeshPart") then
			child:Destroy()
		end
	end
end

map = Instance.new("Folder")
map.Name = "AnimeVillage"
map.Parent = Workspace

local SIZE = CONFIG.plotSize

-- ============================ الأرضية والممرات ============================
local groundFolder = folder("Ground")
part{
	Size = V3(SIZE, 4, SIZE),
	Position = V3(0, -2, 0),
	Material = Enum.Material.Grass,
	Color = C3(104, 146, 78),
	Parent = groundFolder,
}

-- ميدان دائري حجري في النص
cylinder{
	Size = V3(0.6, 78, 78),
	CFrame = CF(V3(0, 0.25, 0)) * CFrame.Angles(0, 0, math.rad(90)),
	Material = Enum.Material.Cobblestone,
	Color = C3(178, 172, 162),
	Parent = groundFolder,
}

-- ممرات: أربع جهات من الميدان
local function path(dirX, dirZ, length)
	part{
		Size = V3(dirX ~= 0 and length or 16, 0.4, dirZ ~= 0 and length or 16),
		Position = V3(dirX * (length / 2 + 38), 0.2, dirZ * (length / 2 + 38)),
		Material = Enum.Material.Slate,
		Color = C3(96, 96, 104),
		Parent = groundFolder,
	}
end
path(0, -1, 120)
path(0, 1, 120)
path(-1, 0, 120)
path(1, 0, 120)

-- حواف الماب
for _, s in ipairs({ { 0, -1 }, { 0, 1 }, { -1, 0 }, { 1, 0 } }) do
	part{
		Size = V3(s[1] ~= 0 and 3 or SIZE, 8, s[2] ~= 0 and 3 or SIZE),
		Position = V3(s[1] * (SIZE / 2), 2, s[2] * (SIZE / 2)),
		Material = Enum.Material.Rock,
		Color = C3(88, 84, 78),
		Parent = groundFolder,
	}
end

-- ============================ البيوت ============================
local houseFolder = folder("Houses")

local function house(pos, rotY, w, d, h, wallColor, roofColor)
	local model = Instance.new("Model")
	model.Name = "House"
	model.Parent = houseFolder

	local cf = CF(pos) * CFrame.Angles(0, rotY, 0)

	part{ -- الجدران (صندوق)
		Size = V3(w, h, d),
		CFrame = cf * CF(0, h / 2, 0),
		Material = Enum.Material.WoodPlanks,
		Color = wallColor,
		Parent = model,
	}

	part{ -- قاعدة
		Size = V3(w + 1.5, 0.8, d + 1.5),
		CFrame = cf * CF(0, 0.4, 0),
		Material = Enum.Material.Concrete,
		Color = C3(150, 146, 140),
		Parent = model,
	}

	-- سقف مائل: بلاطتين مائلتين + مثلث أمامي وخلفي
	local slope = math.rad(28)
	local roofLen = math.sqrt((d / 2) * (d / 2) + (h * 0.45) * (h * 0.45))
	part{
		Size = V3(w + 2.5, 0.5, roofLen),
		CFrame = cf * CF(0, h + h * 0.22, -d / 4) * CFrame.Angles(slope, 0, 0),
		Material = Enum.Material.Wood,
		Color = roofColor,
		Parent = model,
	}
	part{
		Size = V3(w + 2.5, 0.5, roofLen),
		CFrame = cf * CF(0, h + h * 0.22, d / 4) * CFrame.Angles(-slope, 0, 0),
		Material = Enum.Material.Wood,
		Color = roofColor,
		Parent = model,
	}

	part{ -- باب
		Size = V3(4.2, 7, 0.6),
		CFrame = cf * CF(0, 3.5, -d / 2 - 0.1),
		Material = Enum.Material.Wood,
		Color = C3(96, 62, 42),
		Parent = model,
	}

	for _, side in ipairs({ -1, 1 }) do -- نوافذ مضيئة
		part{
			Size = V3(3.6, 3.6, 0.4),
			CFrame = cf * CF(side * w * 0.28, h * 0.62, -d / 2 - 0.05),
			Material = Enum.Material.Glass,
			Color = C3(255, 236, 190),
			Transparency = 0.25,
			Parent = model,
		}
	end

	part{ -- عتبة
		Size = V3(7, 0.6, 3),
		CFrame = cf * CF(0, 0.3, -d / 2 - 1.6),
		Material = Enum.Material.WoodPlanks,
		Color = C3(128, 96, 70),
		Parent = model,
	}

	local light = Instance.new("PointLight")
	light.Brightness = 1.2
	light.Range = 18
	light.Color = C3(255, 210, 150)
	light.Parent = model:FindFirstChildWhichIsA("BasePart")
	return model
end

local wallColors = { C3(226, 214, 190), C3(208, 224, 226), C3(240, 224, 214), C3(214, 208, 226) }
local roofColors = { C3(120, 72, 66), C3(78, 96, 110), C3(128, 92, 60), C3(92, 78, 104) }
local placed = 0
local radius = SIZE * 0.30
for i = 0, CONFIG.houses - 1 do
	local ang = (i / CONFIG.houses) * math.pi * 2 + 0.4
	local x = math.cos(ang) * radius
	local z = math.sin(ang) * radius
	local rot = math.atan2(-x, -z)
	house(V3(x, 0, z), rot, 20 + (i % 3) * 3, 16 + (i % 2) * 3, 13,
		wallColors[(i % #wallColors) + 1], roofColors[(i % #roofColors) + 1])
	placed = placed + 1
end

-- ============================ بوابة توري ============================
local gate = folder("ToriiGate")
local red = C3(198, 58, 48)
part{
	Size = V3(3.2, 26, 3.2), Position = V3(-13, 13, -62),
	Material = Enum.Material.Wood, Color = red, Parent = gate,
}
part{
	Size = V3(3.2, 26, 3.2), Position = V3(13, 13, -62),
	Material = Enum.Material.Wood, Color = red, Parent = gate,
}
part{
	Size = V3(40, 2.6, 3.4), Position = V3(0, 27.5, -62),
	Material = Enum.Material.Wood, Color = red, Parent = gate,
}
part{
	Size = V3(44, 1.8, 4.2), Position = V3(0, 24.4, -62),
	Material = Enum.Material.Wood, Color = C3(150, 40, 36), Parent = gate,
}
part{
	Size = V3(4, 4.5, 3.6), Position = V3(0, 20.5, -62),
	Material = Enum.Material.Wood, Color = C3(40, 36, 36), Parent = gate,
}

-- ============================ المزار ============================
local shrine = folder("Shrine")
part{
	Size = V3(42, 3, 34), Position = V3(0, 1.5, 92),
	Material = Enum.Material.Cobblestone, Color = C3(168, 162, 152), Parent = shrine,
}
for i = 1, 4 do
	part{
		Size = V3(16, 0.6, 4), Position = V3(0, 3 + i * 0.05, 92 - 19 - i * 3),
		Material = Enum.Material.Cobblestone, Color = C3(178, 172, 162), Parent = shrine,
	}
end
part{
	Size = V3(30, 18, 22), Position = V3(0, 12, 96),
	Material = Enum.Material.WoodPlanks, Color = C3(190, 172, 148), Parent = shrine,
}
for _, side in ipairs({ -1, 1 }) do
	part{
		Size = V3(26, 0.7, 15),
		CFrame = CF(side * 8, 21.5, 96) * CFrame.Angles(0, 0, math.rad(side * 22)),
		Material = Enum.Material.Wood, Color = C3(88, 56, 48), Parent = shrine,
	}
end
part{
	Size = V3(10, 0.8, 10), Position = V3(0, 4, 78),
	Material = Enum.Material.Wood, Color = C3(110, 76, 54), Parent = shrine,
}
ball{
	Size = V3(4, 4, 4), Position = V3(0, 6.6, 78),
	Material = Enum.Material.Neon, Color = C3(255, 214, 150), Parent = shrine,
}
local shrineLight = Instance.new("PointLight")
shrineLight.Brightness = 2.4
shrineLight.Range = 40
shrineLight.Color = C3(255, 208, 150)
shrineLight.Parent = map:FindFirstChild("Shrine"):FindFirstChildWhichIsA("BasePart")

-- ============================ أشجار الكرز ============================
local treeFolder = folder("CherryTrees")
local function cherryTree(x, z)
	local trunkH = 15 + math.random() * 6
	part{
		Size = V3(3.2, trunkH, 3.2),
		CFrame = CF(x, trunkH / 2, z) * CFrame.Angles(math.rad(math.random(-4, 4)), 0, math.rad(math.random(-4, 4))),
		Material = Enum.Material.Wood, Color = C3(92, 62, 48), Parent = treeFolder,
	}
	local blobs = 4
	for b = 1, blobs do
		local ang = (b / blobs) * math.pi * 2
		local rr = 4 + math.random() * 3
		ball{
			Size = V3(13 + math.random() * 5, 11 + math.random() * 4, 13 + math.random() * 5),
			Position = V3(x + math.cos(ang) * rr, trunkH + 3 + math.random() * 4, z + math.sin(ang) * rr),
			Material = Enum.Material.Grass,
			Color = (b % 2 == 0) and C3(255, 190, 214) or C3(248, 168, 200),
			Transparency = 0.05,
			CastShadow = true,
			Parent = treeFolder,
		}
	end
end

math.randomseed(os.time())
for i = 1, CONFIG.cherryTrees do
	local ang = math.random() * math.pi * 2
	local rr = SIZE * (0.36 + math.random() * 0.11)
	cherryTree(math.cos(ang) * rr, math.sin(ang) * rr)
end

-- ============================ الفوانيس ============================
local lanternFolder = folder("Lanterns")
for i = 1, CONFIG.lanterns do
	local t = (i / CONFIG.lanterns) * math.pi * 2
	local x, z = math.cos(t) * 52, math.sin(t) * 52
	part{
		Size = V3(1.2, 14, 1.2), Position = V3(x, 7, z),
		Material = Enum.Material.Wood, Color = C3(70, 52, 44), Parent = lanternFolder,
	}
	local glow = ball{
		Size = V3(4.2, 5.2, 4.2), Position = V3(x, 15, z),
		Material = Enum.Material.Neon, Color = C3(255, 186, 120), Parent = lanternFolder,
	}
	local pl = Instance.new("PointLight")
	pl.Brightness = 2.6
	pl.Range = 34
	pl.Color = C3(255, 186, 120)
	pl.Parent = glow
end

-- ============================ نافورة ============================
local fountain = folder("Fountain")
cylinder{
	Size = V3(1.2, 26, 26), CFrame = CF(0, 0.6, 0) * CFrame.Angles(0, 0, math.rad(90)),
	Material = Enum.Material.Marble, Color = C3(224, 220, 212), Parent = fountain,
}
part{
	Size = V3(20, 1.4, 20), Position = V3(0, 1.6, 0),
	Material = Enum.Material.Glass, Color = C3(120, 200, 226), Transparency = 0.25,
	CanCollide = false, Parent = fountain,
}
cylinder{
	Size = V3(10, 2.4, 2.4),
	CFrame = CF(0, 6, 0) * CFrame.Angles(0, 0, math.rad(90)),
	Material = Enum.Material.Marble, Color = C3(214, 210, 202), Parent = fountain,
}
ball{
	Size = V3(3.4, 3.4, 3.4), Position = V3(0, 5.4, 0),
	Material = Enum.Material.Neon, Color = C3(150, 226, 255), Parent = fountain,
}

-- ============================ السبون + لوحة الترحيب ============================
local spawn = Instance.new("SpawnLocation")
spawn.Anchored = true
spawn.Size = V3(14, 0.8, 14)
spawn.Position = V3(0, 0.6, 26)
spawn.Material = Enum.Material.Neon
spawn.Color = C3(120, 220, 190)
spawn.Transparency = 0.25
spawn.TopSurface = Enum.SurfaceType.Smooth
spawn.Parent = map

local signBoard = part{
	Size = V3(26, 10, 1.2), Position = V3(0, 9, 68),
	Material = Enum.Material.Wood, Color = C3(64, 48, 40), Parent = map,
}
for _, side in ipairs({ -1, 1 }) do
	part{
		Size = V3(1.6, 10, 1.6), Position = V3(side * 10, 5, 68),
		Material = Enum.Material.Wood, Color = C3(84, 62, 50), Parent = map,
	}
end
local sgui = Instance.new("SurfaceGui")
sgui.Face = Enum.NormalId.Front
sgui.CanvasSize = Vector2.new(650, 250)
sgui.Parent = signBoard
local label = Instance.new("TextLabel")
label.Size = UDim2.fromScale(1, 1)
label.BackgroundTransparency = 1
label.Text = "ANIME VILLAGE"
label.TextColor3 = C3(255, 226, 170)
label.TextScaled = true
label.Font = Enum.Font.GothamBlack
label.Parent = sgui

-- ============================ الإضاءة ============================
Lighting.ClockTime = CONFIG.night and 0.4 or 17.6
Lighting.Brightness = CONFIG.night and 1.4 or 2.4
Lighting.ExposureCompensation = 0.15
Lighting.EnvironmentDiffuseScale = 0.45
Lighting.EnvironmentSpecularScale = 0.3
Lighting.GlobalShadows = true
Lighting.ShadowSoftness = 0.35
Lighting.Ambient = CONFIG.night and C3(24, 26, 44) or C3(88, 84, 96)
Lighting.OutdoorAmbient = CONFIG.night and C3(30, 32, 52) or C3(130, 126, 136)

local function ensure(className, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName ~= className then
		found:Destroy()
		found = nil
	end
	if not found then
		found = Instance.new(className)
		found.Name = name
		found.Parent = Lighting
	end
	return found
end

local atmo = ensure("Atmosphere", "VillageAtmosphere")
atmo.Density = CONFIG.night and 0.38 or 0.32
atmo.Offset = 0.12
atmo.Color = CONFIG.night and C3(120, 130, 180) or C3(255, 216, 176)
atmo.Decay = CONFIG.night and C3(40, 46, 90) or C3(126, 96, 140)
atmo.Glare = 0.35
atmo.Haze = 1.8

local bloom = ensure("BloomEffect", "VillageBloom")
bloom.Intensity = CONFIG.night and 1.1 or 0.65
bloom.Size = 26
bloom.Threshold = 0.95

local cc = ensure("ColorCorrectionEffect", "VillageColor")
cc.TintColor = CONFIG.night and C3(196, 206, 255) or C3(255, 242, 226)
cc.Contrast = 0.08
cc.Saturation = 0.14

-- شمس/قمر
local sun = Lighting:FindFirstChildOfClass("SunRaysEffect") or Instance.new("SunRaysEffect")
sun.Name = "VillageSunRays"
sun.Intensity = CONFIG.night and 0.05 or 0.14
sun.Spread = 0.9
sun.Parent = Lighting

-- ============================ تقرير ============================
local function count(inst)
	local n = 0
	for _, d in ipairs(inst:GetDescendants()) do
		if d:IsA("BasePart") then
			n = n + 1
		end
	end
	return n
end

print("========================================")
print("ANIME VILLAGE جاهز")
print("البيوت: " .. placed .. "   الأشجار: " .. CONFIG.cherryTrees .. "   الفوانيس: " .. CONFIG.lanterns)
print("عدد الأجزاء: " .. count(map))
print("الحجم: " .. SIZE .. "×" .. SIZE .. " ستَد")
print("كل شي داخل Folder اسمه AnimeVillage — تقدر تحرّكه أو تحذفه كامل")
print("========================================")
