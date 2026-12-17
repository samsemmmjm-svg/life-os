--!nocheck
-- ================= ASCENSION BUILDER =================
-- Command Bar: فعّل Multi-line → الصق → Run → بعدها Play (F5)
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local StarterPlayer = game:GetService("StarterPlayer")
local V, C, CF = Vector3.new, Color3.fromRGB, CFrame.new

local old = Workspace:FindFirstChild("AscensionStage")
if old then old:Destroy() end
local sps = StarterPlayer:FindFirstChild("StarterPlayerScripts")
if sps then
	local oldScript = sps:FindFirstChild("AscensionShow")
	if oldScript then oldScript:Destroy() end
end

local stage = Instance.new("Folder")
stage.Name = "AscensionStage"
stage.Parent = Workspace

local function part(name, size, pos, color, material)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Size = size
	p.Position = pos
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Parent = stage
	return p
end

-- أرضية
part("Floor", V(240, 2, 240), V(0, -1, 0), C(16, 17, 24), Enum.Material.Slate)
local floorDisc = part("FloorDisc", V(0.4, 92, 92), V(0, 0.05, 0), C(30, 32, 44), Enum.Material.Marble)
floorDisc.Shape = Enum.PartType.Cylinder
floorDisc.CFrame = CF(V(0, 0.05, 0)) * CFrame.Angles(0, 0, math.rad(90))

-- حلقة أرضية من مقاطع (مش قرص)
for i = 1, 56 do
	local a = (i / 56) * math.pi * 2
	local seg = part("RingSeg" .. i, V(1.1, 0.25, 2.6),
		V(math.cos(a) * 15, 0.2, math.sin(a) * 15), C(255, 186, 60), Enum.Material.Neon)
	seg.CFrame = CF(V(math.cos(a) * 15, 0.2, math.sin(a) * 15)) * CFrame.Angles(0, -a, 0)
	seg.Transparency = 0.2
end

-- أعمدة
for i = 1, 8 do
	local a = (i / 8) * math.pi * 2
	local x, z = math.cos(a) * 24, math.sin(a) * 24
	part("Pillar" .. i, V(2.2, 26, 2.2), V(x, 13, z), C(24, 26, 36), Enum.Material.Slate)
	local cap = part("Cap" .. i, V(3.2, 1.2, 3.2), V(x, 26.6, z), C(255, 186, 60), Enum.Material.Neon)
	cap.Transparency = 0.15
	local light = Instance.new("PointLight")
	light.Color = C(255, 186, 60)
	light.Brightness = 1.4
	light.Range = 30
	light.Parent = cap
end

-- إضاءة
Lighting.ClockTime = 0.3
Lighting.Brightness = 1
Lighting.GlobalShadows = true
Lighting.EnvironmentDiffuseScale = 0.35
Lighting.EnvironmentSpecularScale = 0.4
Lighting.Ambient = C(16, 18, 30)
Lighting.OutdoorAmbient = C(22, 24, 40)

local function ensure(class, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName == class then return found end
	local ok, inst = pcall(Instance.new, class)
	if not ok or not inst then return nil end
	inst.Name = name
	inst.Parent = Lighting
	return inst
end
local atmo = ensure("Atmosphere", "AscensionAtmosphere")
if atmo then
	atmo.Density = 0.4
	atmo.Color = C(120, 110, 110)
	atmo.Decay = C(40, 30, 20)
	atmo.Glare = 0.5
	atmo.Haze = 2
end
local sky = ensure("Sky", "AscensionSky")
if sky then
	sky.StarCount = 0
	sky.CelestialBodiesShown = false
end

local runtime = [[
--!nocheck
-- ================= ASCENSION: تحول سوبر سايان (ستايل) =================
-- LocalScript داخل StarterPlayerScripts — يشتغل في Play على شخصيتك نفسها.
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local RunService = game:GetService("RunService")
local Lighting = game:GetService("Lighting")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local cam = workspace.CurrentCamera
local GOLD = Color3.fromRGB(255, 193, 46)
local WHITE = Color3.fromRGB(255, 251, 236)
local BUSY = false

-- ===================== أدوات =====================
local fx = Instance.new("Folder")
fx.Name = "AscensionFX"
fx.Parent = workspace

local function neow(size, cf, color, trans)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Size = size
	p.CFrame = cf
	p.Transparency = trans or 0
	p.Parent = fx
	return p
end

local function shard(size, cf, color)
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = true
	p.Material = Enum.Material.Slate
	p.Color = color
	p.Size = size
	p.CFrame = cf
	p.Parent = fx
	return p
end

-- حلقة أرضية من مقاطع (مش قرص) — تنفتح وتتلاشى
local function ringBurst(radius, y, life, color, segments)
	local segs = segments or math.clamp(math.floor(radius * 2.6), 28, 64)
	local w = math.max(0.55, radius * 0.07)
	local items = {}
	for i = 1, segs do
		local a = (i / segs) * math.pi * 2
		local p = neow(Vector3.new(w, 0.45, radius * 0.2),
			CFrame.new(math.cos(a) * radius, y, math.sin(a) * radius) * CFrame.Angles(0, -a, 0), color, 0.05)
		items[#items + 1] = { p = p, a = a }
	end
	for _, it in ipairs(items) do
		local a = it.a
		local endR = radius * 2.7
		TweenService:Create(it.p, TweenInfo.new(life, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), {
			CFrame = CFrame.new(math.cos(a) * endR, y, math.sin(a) * endR) * CFrame.Angles(0, -a, 0),
			Size = Vector3.new(w * 0.3, 0.25, radius * 0.5),
			Transparency = 1,
		}):Play()
	end
	task.delay(life + 0.4, function()
		for _, it in ipairs(items) do
			it.p:Destroy()
		end
	end)
end

-- كرة صدمة تنفتح وتتلاشى
local function sphereBurst(pos, size, life, color)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.Material = Enum.Material.Neon
	p.Color = color
	p.Size = Vector3.new(2, 2, 2)
	p.CFrame = CFrame.new(pos)
	p.Transparency = 0.25
	p.Parent = fx
	TweenService:Create(p, TweenInfo.new(life, Enum.EasingStyle.Exponential, Enum.EasingDirection.Out), {
		Size = Vector3.new(size, size, size),
		Transparency = 1,
	}):Play()
	task.delay(life + 0.2, function()
		p:Destroy()
	end)
end

-- شعر ذهبي: أشواك مبنية من أجزاء، ملحومة بالرأس
local function buildHair(head, color)
	local folder = Instance.new("Folder")
	folder.Name = "GoldenHair"
	local base = head.CFrame
	local hy = head.Size.Y * 0.5
	local spikes = 16
	for i = 1, spikes do
		local a = (i / spikes) * math.pi * 2
		local p = Instance.new("Part")
		p.Name = "Spike" .. i
		p.Size = Vector3.new(0.85, 2.6 + math.random() * 3.2, 0.85)
		p.Material = Enum.Material.Neon
		p.Color = color
		p.Transparency = 1
		p.CanCollide = false
		p.CanQuery = false
		p.Massless = true
		p.Anchored = false
		local tilt = math.rad(-28 - math.random() * 28)
		local r = 0.9 + math.random() * 0.5
		p.CFrame = base * CFrame.new(math.cos(a) * r, hy * 0.75, math.sin(a) * r)
			* CFrame.Angles(tilt, a, 0)
		p.Parent = folder
		local w = Instance.new("WeldConstraint")
		w.Part0 = head
		w.Part1 = p
		w.Parent = p
	end
	-- غرّة أمامية
	for i = -2, 2 do
		local p = Instance.new("Part")
		p.Size = Vector3.new(0.8, 2.2, 0.8)
		p.Material = Enum.Material.Neon
		p.Color = color
		p.Transparency = 1
		p.Massless = true
		p.CanCollide = false
		p.Anchored = false
		p.CFrame = base * CFrame.new(i * 0.55, hy * 0.5, head.Size.Z * 0.42)
			* CFrame.Angles(math.rad(-50), 0, math.rad(i * 9))
		p.Parent = folder
		local w = Instance.new("WeldConstraint")
		w.Part0 = head
		w.Part1 = p
		w.Parent = p
	end
	folder.Parent = head.Parent or workspace
	return folder
end

local function fadeHair(folder, target, time)
	for _, p in ipairs(folder:GetDescendants()) do
		if p:IsA("BasePart") then
			TweenService:Create(p, TweenInfo.new(time or 0.35), { Transparency = target }):Play()
		end
	end
end

-- ===================== الواجهة =====================
local gui = Instance.new("ScreenGui")
gui.Name = "AscensionUI"
gui.IgnoreGuiInset = true
gui.ResetOnSpawn = false
gui.DisplayOrder = 60
gui.Parent = player:WaitForChild("PlayerGui")

local fade = Instance.new("Frame")
fade.Size = UDim2.fromScale(1, 1)
fade.BackgroundColor3 = Color3.new(0, 0, 0)
fade.BorderSizePixel = 0
fade.ZIndex = 10
fade.Parent = gui

local flash = Instance.new("Frame")
flash.Size = UDim2.fromScale(1, 1)
flash.BackgroundColor3 = Color3.fromRGB(255, 248, 224)
flash.BackgroundTransparency = 1
flash.BorderSizePixel = 0
flash.ZIndex = 12
flash.Parent = gui

local barTop = Instance.new("Frame")
barTop.Size = UDim2.fromScale(1, 0.11)
barTop.Position = UDim2.fromScale(0, -0.11)
barTop.BackgroundColor3 = Color3.new(0, 0, 0)
barTop.BorderSizePixel = 0
barTop.ZIndex = 9
barTop.Parent = gui

local barBot = barTop:Clone()
barBot.Position = UDim2.fromScale(0, 1)
barBot.Parent = gui

local title = Instance.new("TextLabel")
title.AnchorPoint = Vector2.new(0.5, 0.5)
title.Position = UDim2.fromScale(0.5, 0.42)
title.Size = UDim2.fromScale(1, 0.13)
title.BackgroundTransparency = 1
title.Font = Enum.Font.GothamBlack
title.TextScaled = true
title.TextColor3 = GOLD
title.TextTransparency = 1
title.TextStrokeTransparency = 1
title.TextStrokeColor3 = Color3.fromRGB(90, 40, 0)
title.Text = "GOLDEN ASCENSION"
title.ZIndex = 11
title.Parent = gui

local sub = Instance.new("TextLabel")
sub.AnchorPoint = Vector2.new(0.5, 0.5)
sub.Position = UDim2.fromScale(0.5, 0.53)
sub.Size = UDim2.fromScale(1, 0.04)
sub.BackgroundTransparency = 1
sub.Font = Enum.Font.GothamMedium
sub.TextScaled = true
sub.TextColor3 = WHITE
sub.TextTransparency = 1
sub.Text = "POWER  AWAKENS"
sub.ZIndex = 11
sub.Parent = gui

-- ===================== الإضاءة =====================
local function ensure(class, name)
	local found = Lighting:FindFirstChild(name)
	if found and found.ClassName == class then
		return found
	end
	local ok, inst = pcall(Instance.new, class)
	if not ok or not inst then
		return nil
	end
	inst.Name = name
	inst.Parent = Lighting
	return inst
end

local bloom = ensure("BloomEffect", "AscensionBloom")
if bloom then
	bloom.Intensity = 0.6
	bloom.Size = 30
	bloom.Threshold = 0.85
end
local cc = ensure("ColorCorrectionEffect", "AscensionColor")
if cc then
	cc.Saturation = 0.05
	cc.Contrast = 0.05
	cc.Brightness = 0
	cc.TintColor = Color3.fromRGB(255, 255, 255)
end
local dof = ensure("DepthOfFieldEffect", "AscensionDoF")
if dof then
	dof.FarIntensity = 0.35
	dof.FocusDistance = 30
	dof.InFocusRadius = 18
	dof.NearIntensity = 0.2
end

-- ===================== الجزيئات =====================
local torso = nil
local function auraEmitters(character)
	torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
		or character:FindFirstChild("HumanoidRootPart")
	local made = {}
	if not torso then
		return made
	end
	local function emitter(props)
		local ok, e = pcall(function()
			local em = Instance.new("ParticleEmitter")
			em.Texture = props.texture
			em.LightEmission = 1
			em.LightInfluence = 0
			em.Color = props.color
			em.Size = props.size
			em.Transparency = props.transparency
			em.Lifetime = props.lifetime
			em.Speed = props.speed
			em.SpreadAngle = props.spread or Vector2.new(18, 18)
			em.Acceleration = props.accel or Vector3.new(0, 12, 0)
			em.Drag = props.drag or 3
			em.Rotation = NumberRange.new(0, 360)
			em.RotSpeed = NumberRange.new(-60, 60)
			em.ZOffset = props.zoffset or -1
			em.EmissionDirection = Enum.NormalId.Top
			em.Rate = 0
			em.Enabled = false
			em.Parent = torso
			return em
		end)
		if ok and e then
			made[#made + 1] = e
		end
		return e
	end

	emitter({
		texture = "rbxasset://textures/particles/sparkles_main.dds",
		color = ColorSequence.new(GOLD, WHITE),
		size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 1.8),
			NumberSequenceKeypoint.new(0.55, 3.4),
			NumberSequenceKeypoint.new(1, 0),
		}),
		transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.9),
			NumberSequenceKeypoint.new(0.35, 0.15),
			NumberSequenceKeypoint.new(1, 1),
		}),
		lifetime = NumberRange.new(0.55, 1.3),
		speed = NumberRange.new(10, 22),
		spread = Vector2.new(30, 30),
		accel = Vector3.new(0, 22, 0),
		drag = 2,
	})
	emitter({
		texture = "rbxasset://textures/particles/smoke_main.dds",
		color = ColorSequence.new(Color3.fromRGB(255, 170, 60), Color3.fromRGB(120, 60, 10)),
		size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 2),
			NumberSequenceKeypoint.new(1, 6),
		}),
		transparency = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.95),
			NumberSequenceKeypoint.new(0.3, 0.55),
			NumberSequenceKeypoint.new(1, 1),
		}),
		lifetime = NumberRange.new(1.2, 2.4),
		speed = NumberRange.new(6, 14),
		spread = Vector2.new(45, 45),
		accel = Vector3.new(0, 18, 0),
		drag = 1,
		zoffset = -2,
	})
	return made
end

-- ===================== الصواعق =====================
local bolts = {}
local function makeBolts()
	for i = 1, 7 do
		bolts[i] = neow(Vector3.new(0.3, 8, 0.3), CFrame.new(0, 10, 0), WHITE, 1)
	end
end

local shaking = 0
local boltActive = false
RunService.RenderStepped:Connect(function()
	if not boltActive then
		return
	end
	local t = os.clock()
	for i, b in ipairs(bolts) do
		if b and b.Parent then
			local a = math.random() * math.pi * 2
			local r = 2.2 + math.random() * 2.4
			b.CFrame = CFrame.new(
				math.cos(a) * r,
				6 + math.random() * 7,
				math.sin(a) * r
			) * CFrame.Angles(math.random(-40, 40) * 0.017, a, math.random(-40, 40) * 0.017)
			b.Transparency = (math.noise(t * 9 + i) > 0.1) and 0.15 or 1
		end
	end
end)

-- ===================== الصخور الطائرة =====================
local rocks = {}
local rockSpin = false
local function makeRocks(center)
	for i = 1, 14 do
		local a = (i / 14) * math.pi * 2 + math.random() * 0.3
		local r = 3.5 + math.random() * 3
		local s = 0.6 + math.random() * 1.2
		local p = shard(Vector3.new(s, s, s),
			CFrame.new(center.X + math.cos(a) * r, center.Y - 2.5, center.Z + math.sin(a) * r),
			Color3.fromRGB(70, 66, 62))
		rocks[#rocks + 1] = { p = p, base = p.CFrame, phase = math.random() * 6 }
	end
end

RunService.RenderStepped:Connect(function(dt)
	if not rockSpin then
		return
	end
	local t = os.clock()
	for _, r in ipairs(rocks) do
		if r.p.Parent then
			local lift = 2 + math.sin(t * 2 + r.phase) * 1.2
			r.p.CFrame = r.base * CFrame.new(0, lift, 0)
				* CFrame.Angles(t * 0.8 + r.phase, t * 0.6, t * 0.4)
		end
	end
end)

-- ===================== مشهد التحول =====================
local function shakeCam(amount, time)
	shaking = amount
	task.delay(time or 0.4, function()
		shaking = 0
	end)
end

local function cinematicCamera(cf, fov, time, style)
	local info = TweenInfo.new(time or 1.2, style or Enum.EasingStyle.Cubic, Enum.EasingDirection.InOut)
	TweenService:Create(cam, info, { CFrame = cf, FieldOfView = fov }):Play()
end

RunService.RenderStepped:Connect(function()
	if shaking > 0 then
		local t = os.clock()
		cam.CFrame = cam.CFrame * CFrame.new(
			math.noise(t * 12) * shaking,
			math.noise(t * 12 + 40) * shaking,
			math.noise(t * 12 + 80) * shaking
		)
	end
end)

local function ascend()
	if BUSY then
		return
	end
	BUSY = true

	local character = player.Character or player.CharacterAdded:Wait()
	local hum = character:WaitForChild("Humanoid")
	local root = character:WaitForChild("HumanoidRootPart")
	local head = character:FindFirstChild("Head")

	-- نثبّت الشخصية على المسرح
	root.CFrame = CFrame.lookAt(Vector3.new(0, 4, 0), Vector3.new(0, 4, 30))
	hum.WalkSpeed = 0
	hum.JumpPower = 0
	hum.AutoRotate = false

	-- كاميرا سينمائية
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = 55

	local emitters = auraEmitters(character)
	makeBolts()
	makeRocks(root.Position)
	local hair = head and buildHair(head, GOLD) or nil
	local highlight = nil
	pcall(function()
		highlight = Instance.new("Highlight")
		highlight.FillTransparency = 1
		highlight.OutlineTransparency = 1
		highlight.OutlineColor = GOLD
		highlight.DepthMode = Enum.HighlightDepthMode.Occluded
		highlight.Parent = character
	end)

	fade.BackgroundTransparency = 0
	task.spawn(function()
		TweenService:Create(fade, TweenInfo.new(0.9), { BackgroundTransparency = 0.15 }):Play()
		TweenService:Create(barTop, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, 0) }):Play()
		TweenService:Create(barBot, TweenInfo.new(0.7), { Position = UDim2.fromScale(0, 0.89) }):Play()
	end)

	-- ===== شوط 1: لقطة واسعة منخفضة =====
	cinematicCamera(CFrame.lookAt(Vector3.new(0, 5.6, 17), Vector3.new(0, 6.4, 0)), 58, 0.1)
	task.wait(1.1)

	-- ===== شوط 2: مدار أمامي بطيء =====
	local n = 0
	for step = 1, 40 do
		n = step
		local t = step / 40
		local ang = math.rad(-25 + t * 50)
		local r = 15 - t * 3
		cam.CFrame = CFrame.lookAt(
			Vector3.new(math.sin(ang) * r, 5.4 + t * 1.6, math.cos(ang) * r),
			Vector3.new(0, 6.6, 0)
		)
		task.wait(0.05)
	end

	-- ===== شوط 3: الشحن =====
	for _, e in ipairs(emitters) do
		e.Enabled = true
		e.Rate = 60
	end
	boltActive = true
	rockSpin = true
	if cc then
		TweenService:Create(cc, TweenInfo.new(2.2), { Saturation = -0.35, Contrast = 0.18 }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(2.2), { Intensity = 1.6 }):Play()
	end

	-- اهتزاز متصاعد
	for i = 1, 10 do
		shakeCam(0.05 + i * 0.02, 0.3)
		task.wait(0.12)
	end

	-- ===== شوط 4: لمحة ذهبية ثم رجوع (تشنّج) =====
	if hair then
		fadeHair(hair, 0.35, 0.18)
		task.wait(0.25)
		fadeHair(hair, 1, 0.18)
		task.wait(0.35)
		fadeHair(hair, 0.2, 0.12)
		task.wait(0.16)
		fadeHair(hair, 1, 0.12)
	end
	if highlight then
		TweenService:Create(highlight, TweenInfo.new(0.2), { OutlineTransparency = 0.35 }):Play()
		task.wait(0.3)
		TweenService:Create(highlight, TweenInfo.new(0.2), { OutlineTransparency = 1 }):Play()
	end
	task.wait(0.2)

	-- ===== شوط 5: الانفجار =====
	local center = root.Position + Vector3.new(0, 1.5, 0)
	flash.BackgroundTransparency = 0
	sphereBurst(center, 60, 0.9, WHITE)
	ringBurst(9, 0.6, 1.4, WHITE)
	ringBurst(6, 1.1, 1.7, GOLD)
	shakeCam(0.35, 0.7)
	if dof then
		TweenService:Create(dof, TweenInfo.new(0.25), { FocusDistance = 12, InFocusRadius = 6 }):Play()
	end
	cinematicCamera(CFrame.lookAt(Vector3.new(0, 7.5, 8.5), Vector3.new(0, 7.4, 0)), 92, 0.12)
	task.wait(0.14)
	cinematicCamera(CFrame.lookAt(Vector3.new(0, 7.2, 9.5), Vector3.new(0, 7.2, 0)), 40, 0.5, Enum.EasingStyle.Exponential)
	TweenService:Create(flash, TweenInfo.new(0.5), { BackgroundTransparency = 1 }):Play()

	if hair then
		fadeHair(hair, 0, 0.28)
	end
	if highlight then
		TweenService:Create(highlight, TweenInfo.new(0.3), { OutlineTransparency = 0.15 }):Play()
	end
	if cc then
		TweenService:Create(cc, TweenInfo.new(0.4), { Saturation = 0.55, Contrast = 0.25, Brightness = 0.06, TintColor = Color3.fromRGB(255, 246, 214) }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(0.4), { Intensity = 3.2 }):Play()
	end
	for _, e in ipairs(emitters) do
		e.Rate = 220
	end
	root.CFrame = CFrame.lookAt(Vector3.new(0, 4, 0), Vector3.new(0, 4, 30))
	task.wait(0.9)

	-- ===== شوط 6: لقطة الوجه =====
	cinematicCamera(CFrame.lookAt(Vector3.new(0.9, 7.5, 4.2), Vector3.new(0, 7.2, 0)), 34, 0.9)
	task.wait(1.0)
	shakeCam(0.12, 0.5)

	-- ===== شوط 7: خلفية واسعة + العنوان =====
	cinematicCamera(CFrame.lookAt(Vector3.new(0, 6.2, 14), Vector3.new(0, 7, 0)), 48, 1.4)
	task.wait(0.5)
	TweenService:Create(title, TweenInfo.new(0.7, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		TextTransparency = 0,
		TextStrokeTransparency = 0.6,
	}):Play()
	task.wait(0.45)
	TweenService:Create(sub, TweenInfo.new(0.7), { TextTransparency = 0.15 }):Play()
	task.wait(2.4)

	-- ===== النهاية =====
	TweenService:Create(title, TweenInfo.new(0.8), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	TweenService:Create(sub, TweenInfo.new(0.8), { TextTransparency = 1 }):Play()
	TweenService:Create(barTop, TweenInfo.new(0.8), { Position = UDim2.fromScale(0, -0.11) }):Play()
	TweenService:Create(barBot, TweenInfo.new(0.8), { Position = UDim2.fromScale(0, 1) }):Play()
	task.wait(0.7)
	TweenService:Create(fade, TweenInfo.new(0.9), { BackgroundTransparency = 1 }):Play()
	task.wait(0.9)

	cam.CameraType = Enum.CameraType.Custom
	cam.FieldOfView = 70
	hum.WalkSpeed = 16
	hum.JumpPower = 50
	hum.AutoRotate = true
	if dof then
		TweenService:Create(dof, TweenInfo.new(1.2), { FocusDistance = 30, InFocusRadius = 18 }):Play()
	end
	if bloom then
		TweenService:Create(bloom, TweenInfo.new(1.2), { Intensity = 1.2 }):Play()
	end
	if cc then
		TweenService:Create(cc, TweenInfo.new(1.2), { Saturation = 0.3, Contrast = 0.12, Brightness = 0 }):Play()
	end
	-- نخلي الهالة والشعر الذهبي شغّالين بعد التحول
	boltActive = false
	for _, b in ipairs(bolts) do
		if b then
			b.Transparency = 1
		end
	end
	-- تنظيف بعد 25 ثانية
	task.delay(25, function()
		if hair then
			hair:Destroy()
		end
		if highlight then
			highlight:Destroy()
		end
		for _, e in ipairs(emitters) do
			e.Enabled = false
		end
		for _, r in ipairs(rocks) do
			r.p:Destroy()
		end
		for _, b in ipairs(bolts) do
			if b then
				b:Destroy()
			end
		end
	end)

	BUSY = false
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.G then
		ascend()
	end
end)

task.delay(2.5, ascend)
print("ASCENSION ready — اضغط G لإعادة التحول")

]]

local ls = Instance.new("LocalScript")
ls.Name = "AscensionShow"
ls.Source = runtime
if sps then ls.Parent = sps end

print("ASCENSION جاهز — اضغط Play (F5) ثم G لإعادة التحول")
