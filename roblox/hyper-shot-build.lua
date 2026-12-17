--!nocheck
-- HYPER SHOT · stage 1 blockout · square arena, 4 goals, one ball
local Workspace = game:GetService("Workspace")
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerScriptService = game:GetService("ServerScriptService")
local StarterPlayer = game:GetService("StarterPlayer")
local V, C = Vector3.new, Color3.fromRGB

local function wipe(parent, name)
	local found = parent and parent:FindFirstChild(name)
	if found then
		found:Destroy()
	end
end
wipe(Workspace, "HyperShot")
wipe(ReplicatedStorage, "HyperShotKick")
wipe(ServerScriptService, "HyperShotServer")
local sps = StarterPlayer:FindFirstChild("StarterPlayerScripts")
wipe(sps, "HyperShotHUD")

local FLOOR = C(96, 98, 106)
local GOAL = C(120, 220, 255)
local BALL = C(255, 168, 40)

local arena = Instance.new("Folder")
arena.Name = "HyperShot"
arena.Parent = Workspace

local function mk(name, size, cf, color, material, transparency, collide)
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.Size = size
	p.CFrame = cf
	p.Color = color
	p.Material = material or Enum.Material.SmoothPlastic
	p.Transparency = transparency or 0
	p.CanCollide = collide
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = arena
	return p
end

Lighting.ClockTime = 14.5
Lighting.Brightness = 2
Lighting.Ambient = C(110, 110, 120)
Lighting.OutdoorAmbient = C(120, 120, 135)

mk("Floor", V(90, 2, 90), CFrame.new(0, -1, 0), FLOOR, Enum.Material.Concrete, 0, true)

local centerRing = mk("CenterRing", V(0.4, 13, 13), CFrame.new(0, 0.05, 0), C(70, 72, 80), Enum.Material.SmoothPlastic, 0, false)
centerRing.Shape = Enum.PartType.Cylinder
centerRing.CFrame = CFrame.new(0, 0.05, 0) * CFrame.Angles(0, 0, math.rad(90))

-- goal frame helper
local function goal(tag, side)
	local pos, rot = Vector3.new(0, 0, 0), 0
	if side == "north" then
		pos, rot = V(0, 0, -30), 0
	elseif side == "south" then
		pos, rot = V(0, 0, 30), math.rad(180)
	elseif side == "east" then
		pos, rot = V(30, 0, 0), math.rad(90)
	else
		pos, rot = V(-30, 0, 0), math.rad(-90)
	end
	local base = CFrame.new(pos) * CFrame.Angles(0, rot, 0)
	local function localPart(name, size, offset, color, transparency, collide)
		local p = mk(name, size, base * CFrame.new(offset), color, Enum.Material.SmoothPlastic, transparency, collide)
		return p
	end
	localPart("PostL", V(1, 13, 1), V(-9, 6.5, 0), C(235, 235, 240), 0, true)
	localPart("PostR", V(1, 13, 1), V(9, 6.5, 0), C(235, 235, 240), 0, true)
	localPart("Bar", V(19, 1, 1), V(0, 13, 0), C(235, 235, 240), 0, true)
	local net = localPart("Net_" .. tag, V(18, 12, 0.3), V(0, 6, 0.2), GOAL, 0.45, false)
	net.CanQuery = true
	return net
end
goal(1, "north")
goal(2, "east")
goal(3, "south")
goal(4, "west")

local ball = Instance.new("Part")
ball.Name = "Ball"
ball.Shape = Enum.PartType.Ball
ball.Size = V(2.4, 2.4, 2.4)
ball.CFrame = CFrame.new(0, 1.8, 0)
ball.Anchored = true
ball.CanCollide = false
ball.Material = Enum.Material.Neon
ball.Color = BALL
ball.Parent = arena

local spawn = Instance.new("SpawnLocation")
spawn.Name = "PlayerSpawn"
spawn.Size = V(8, 1, 8)
spawn.CFrame = CFrame.lookAt(V(0, 0.5, 14), V(0, 0.5, 0))
spawn.Anchored = true
spawn.Transparency = 0.6
spawn.Color = C(150, 220, 255)
spawn.Material = Enum.Material.Neon
spawn.Neutral = true
spawn.Duration = 0
spawn.TopSurface = Enum.SurfaceType.Smooth
spawn.BottomSurface = Enum.SurfaceType.Smooth
spawn.Parent = arena

local remote = Instance.new("RemoteEvent")
remote.Name = "HyperShotKick"
remote.Parent = ReplicatedStorage

local serverSource = [==[
--!nocheck
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local arena = Workspace:WaitForChild("HyperShot")
local ball = arena:WaitForChild("Ball")
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")

local HOME = Vector3.new(0, 1.8, 0)
local busy = false

local function bezier(a, b, c, t)
	local u = 1 - t
	return a * (u * u) + b * (2 * u * t) + c * (t * t)
end

local function burst(pos)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CastShadow = false
	p.Material = Enum.Material.Neon
	p.Color = Color3.fromRGB(255, 200, 70)
	p.Size = Vector3.new(1, 1, 1)
	p.CFrame = CFrame.new(pos)
	p.Parent = arena
	TweenService:Create(p, TweenInfo.new(0.45, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), {
		Size = Vector3.new(18, 18, 18),
		Transparency = 1,
	}):Play()
	task.delay(0.6, function()
		p:Destroy()
	end)
end

local function returnHome(from)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / 0.45)
		ball.CFrame = CFrame.new(from:Lerp(HOME, t))
		if t >= 1 then
			conn:Disconnect()
			busy = false
		end
	end)
end

kickEvent.OnServerEvent:Connect(function(player, netName, point)
	if busy then
		return
	end
	if type(netName) ~= "string" or typeof(point) ~= "Vector3" then
		return
	end
	local net = arena:FindFirstChild(netName)
	if not net or not net:IsA("BasePart") then
		return
	end
	local localPoint = net.CFrame:PointToObjectSpace(point)
	if math.abs(localPoint.X) > net.Size.X * 0.5 then
		return
	end
	if math.abs(localPoint.Y) > net.Size.Y * 0.5 then
		return
	end
	if math.abs(localPoint.Z) > 1.5 then
		return
	end

	busy = true
	local start = ball.Position
	local target = net.CFrame:PointToWorldSpace(Vector3.new(localPoint.X, localPoint.Y, 0))
	local dist = (target - start).Magnitude
	local dir = (target - start).Unit
	local side = Vector3.new(-dir.Z, 0, dir.X)
	local control = (start + target) * 0.5 + Vector3.new(0, dist * 0.3, 0) + side * (dist * 0.12)
	local duration = math.clamp(dist / 55, 0.35, 0.9)
	local t = 0
	local conn
	conn = RunService.Heartbeat:Connect(function(dt)
		t = math.min(1, t + dt / duration)
		ball.CFrame = CFrame.new(bezier(start, control, target, t)) * CFrame.Angles(t * 10, t * 5, 0)
		if t >= 1 then
			conn:Disconnect()
			burst(target)
			local ls = player:FindFirstChild("leaderstats")
			local goals = ls and ls:FindFirstChild("Goals")
			if goals then
				goals.Value = goals.Value + 1
			end
			task.delay(0.9, function()
				returnHome(ball.Position)
			end)
		end
	end)
end)

local function setupPlayer(player)
	if not player:FindFirstChild("leaderstats") then
		local ls = Instance.new("Folder")
		ls.Name = "leaderstats"
		ls.Parent = player
		local goals = Instance.new("IntValue")
		goals.Name = "Goals"
		goals.Value = 0
		goals.Parent = ls
	end
	player.CharacterAdded:Connect(function(char)
		task.wait(0.3)
		local hrp = char:FindFirstChild("HumanoidRootPart")
		if hrp then
			hrp.CFrame = CFrame.lookAt(hrp.Position, Vector3.new(0, hrp.Position.Y, 0))
		end
	end)
end

Players.PlayerAdded:Connect(setupPlayer)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(setupPlayer, player)
end

]==]
local clientSource = [==[
--!nocheck
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local cam = Workspace.CurrentCamera
local kickEvent = ReplicatedStorage:WaitForChild("HyperShotKick")

local gui = Instance.new("ScreenGui")
gui.Name = "HyperShotHUD"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 40
gui.Parent = player:WaitForChild("PlayerGui")

local goalsLabel = Instance.new("TextLabel")
goalsLabel.AnchorPoint = Vector2.new(0, 0)
goalsLabel.Position = UDim2.new(0, 24, 0, 28)
goalsLabel.Size = UDim2.new(0, 300, 0, 48)
goalsLabel.BackgroundTransparency = 1
goalsLabel.Font = Enum.Font.GothamBlack
goalsLabel.TextScaled = true
goalsLabel.TextXAlignment = Enum.TextXAlignment.Left
goalsLabel.TextColor3 = Color3.fromRGB(255, 226, 150)
goalsLabel.TextStrokeTransparency = 0.5
goalsLabel.Text = "GOALS 0"
goalsLabel.Parent = gui

local hint = Instance.new("TextLabel")
hint.AnchorPoint = Vector2.new(0.5, 0)
hint.Position = UDim2.new(0.5, 0, 0, 28)
hint.Size = UDim2.new(0, 640, 0, 34)
hint.BackgroundTransparency = 1
hint.Font = Enum.Font.GothamMedium
hint.TextScaled = true
hint.TextColor3 = Color3.fromRGB(200, 232, 255)
hint.TextTransparency = 0.15
hint.Text = "look at a goal, then press KICK"
hint.Parent = gui

local kickButton = Instance.new("TextButton")
kickButton.AnchorPoint = Vector2.new(0.5, 1)
kickButton.Position = UDim2.new(0.5, 0, 1, -36)
kickButton.Size = UDim2.new(0, 280, 0, 90)
kickButton.BackgroundColor3 = Color3.fromRGB(255, 176, 40)
kickButton.BackgroundTransparency = 0.1
kickButton.BorderSizePixel = 0
kickButton.Font = Enum.Font.GothamBlack
kickButton.TextScaled = true
kickButton.TextColor3 = Color3.fromRGB(28, 20, 6)
kickButton.Text = "KICK"
kickButton.AutoButtonColor = true
kickButton.Parent = gui

local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 18)
corner.Parent = kickButton

local function flashHint(text)
	hint.Text = text
	hint.TextColor3 = Color3.fromRGB(255, 130, 110)
	task.delay(1.1, function()
		hint.Text = "look at a goal, then press KICK"
		hint.TextColor3 = Color3.fromRGB(200, 232, 255)
	end)
end

local params = RaycastParams.new()
local ok = pcall(function()
	params.FilterType = Enum.RaycastFilterType.Exclude
end)
if not ok then
	pcall(function()
		params.FilterType = Enum.RaycastFilterType.Blacklist
	end)
end

local cooldown = false

local function kick()
	if cooldown then
		return
	end
	cooldown = true
	task.delay(0.6, function()
		cooldown = false
	end)
	params.FilterDescendantsInstances = { player.Character }
	local result = Workspace:Raycast(cam.CFrame.Position, cam.CFrame.LookVector * 400, params)
	if result and result.Instance and string.match(result.Instance.Name, "^Net_%d+$") then
		kickEvent:FireServer(result.Instance.Name, result.Position)
	else
		flashHint("MISS — aim at a goal")
	end
end

kickButton.Activated:Connect(kick)

local ls = player:WaitForChild("leaderstats")
local goals = ls:WaitForChild("Goals")
local function refresh()
	goalsLabel.Text = "GOALS " .. tostring(goals.Value)
	if goals.Value > 0 then
		hint.Text = "keep going — every goal counts"
		hint.TextColor3 = Color3.fromRGB(150, 240, 190)
	end
end
goals.Changed:Connect(refresh)
refresh()

]==]

local server = Instance.new("Script")
server.Name = "HyperShotServer"
server.Source = serverSource
server.Parent = ServerScriptService

if sps then
	local client = Instance.new("LocalScript")
	client.Name = "HyperShotHUD"
	client.Source = clientSource
	client.Parent = sps
end

print("HYPER SHOT stage 1 built — arena 90x90, 4 goals, 1 ball")
